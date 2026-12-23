/**
 * Keeps starboards up to date. Everything is in the database, so a restart loses nothing, and reactions
 * on messages from before the restart count too (they arrive as partials).
 */
import { PermissionFlagsBits, type Client, type Message, type PartialMessage, type Guild, type GuildTextBasedChannel } from 'discord.js'
import { prisma } from '@/lib/database/prisma'
import type { MessageSpec } from '@/lib/messages/message-spec'
import { render, type Values } from '@/lib/messages/template'
import { clip } from '@/bot/helpers/text'
import { dropConfig, emojiKey, getConfig } from '@/systems/shared/config'
import type { StarboardConfig } from './types'
import { buildMessage, channelValues, messageValues, serverValues, userValues } from '@/systems/shared/messages'
import { defineSystem } from '@/systems/shared/system'

const UNKNOWN_MESSAGE = 10008
/** Reactions come in bursts. Wait this long and count once. */
const SETTLE_MS = 1200

const codeOf = (err: unknown) => (err as { code?: number }).code

// ── queue ────────────────────────────────────────────────────────────────────

const waiting = new Set<string>()
const running = new Map<number, Promise<void>>()

/** One change to a board at a time, or two would overwrite each other. */
function enqueue(boardId: number, run: () => Promise<void>): Promise<void> {
  const next = (running.get(boardId) ?? Promise.resolve()).then(run).catch((err) => console.error(`Starboard ${boardId} failed:`, err))
  running.set(boardId, next)
  return next
}

/** A reaction was added to or removed from a message. `key` is undefined when all of them were removed. */
export async function onReactionChange(guild: Guild, channelId: string, messageId: string, key?: string): Promise<void> {
  const { starboards } = await getConfig(guild.id)
  for (const board of starboards) {
    if (!board.enabled || (key !== undefined && board.emojiKey !== key)) continue
    const id = `${board.id}:${messageId}`
    if (waiting.has(id)) continue
    waiting.add(id)
    setTimeout(() => {
      waiting.delete(id)
      void enqueue(board.id, async () => {
        // It may have been changed or deleted in the meantime.
        const now = (await getConfig(guild.id)).starboards.find((s) => s.id === board.id)
        if (now?.enabled) await recount(guild, now, channelId, messageId)
      })
    }, SETTLE_MS)
  }
}

// ── counting ─────────────────────────────────────────────────────────────────

/** Don't show messages to people who can't open the channel they are in. */
function mayShow(guild: Guild, from: GuildTextBasedChannel, board: StarboardConfig): boolean {
  const to = guild.channels.cache.get(board.channelId)
  if (!to || from.id === board.channelId) return false
  const open = (c: typeof from | typeof to) => !!c.permissionsFor(guild.roles.everyone)?.has(PermissionFlagsBits.ViewChannel)
  const adult = (c: object | null) => !!c && 'nsfw' in c && c.nsfw === true
  const source = from.isThread() ? from.parent : from
  if (!source || from.type === 12 /* private thread */) return false
  return (open(source) || !open(to)) && (!adult(source) || adult(to))
}

async function recount(guild: Guild, board: StarboardConfig, channelId: string, messageId: string): Promise<void> {
  const where = { starboardId_messageId: { starboardId: board.id, messageId } }
  const channel = guild.channels.cache.get(channelId) ?? (await guild.channels.fetch(channelId).catch(() => null))
  if (!channel?.isTextBased() || !mayShow(guild, channel, board)) return

  const message = await channel.messages.fetch({ message: messageId, force: true }).catch((err) => {
    if (codeOf(err) === UNKNOWN_MESSAGE) return null
    throw err
  })
  if (!message) return forget(guild, [messageId])

  const reaction = message.reactions.cache.find((r) => emojiKey(r.emoji) === board.emojiKey)
  let count = reaction?.count ?? 0
  if (reaction && count && !board.selfStar) {
    // The first user after the ID just below the author's is the author, if they reacted.
    const users = await reaction.users.fetch({ limit: 1, after: String(BigInt(message.author.id) - BigInt(1)) }).catch(() => null)
    if (users?.has(message.author.id)) count--
  }

  const before = await prisma.starredMessage.findUnique({ where })
  if (!before && count < board.threshold) return
  const member = message.member ?? (message.webhookId ? null : await guild.members.fetch(message.author.id).catch(() => null))
  const values = { ...userValues(message.author, member), ...messageValues(message), ...channelValues(channel) }
  const row = await prisma.starredMessage.upsert({ where, update: { count, values }, create: { starboardId: board.id, messageId, channelId, count, values } })

  if (board.mode === 'board') {
    await drawBoard(guild, board)
    return
  }
  // Once logged it stays, with the count kept up to date.
  if (!row.logMessageId && count < board.threshold) return
  const to = guild.channels.cache.get(board.channelId)
  if (!to?.isTextBased()) return
  const built = buildMessage(board.message, { ...serverValues(guild), ...values, emoji: board.emoji, threshold: String(board.threshold), count: String(count) })
  if (row.logMessageId) {
    if (before?.count === count) return
    // Someone deleted it, and that should stay that way.
    await to.messages.edit(row.logMessageId, built).catch((err) => {
      if (codeOf(err) !== UNKNOWN_MESSAGE) throw err
    })
    return
  }
  const sent = await to.send(built)
  await prisma.starredMessage.update({ where, data: { logMessageId: sent.id } })
}

/** Messages were deleted: take them off the boards. */
async function forget(guild: Guild, messageIds: string[]): Promise<void> {
  const { starboards } = await getConfig(guild.id)
  if (!starboards.length) return
  const rows = await prisma.starredMessage.findMany({ where: { messageId: { in: messageIds }, starboardId: { in: starboards.map((s) => s.id) } } })
  if (!rows.length) return
  await prisma.starredMessage.deleteMany({ where: { messageId: { in: messageIds }, starboardId: { in: rows.map((r) => r.starboardId) } } })
  for (const board of starboards) {
    if (board.enabled && board.mode === 'board' && rows.some((r) => r.starboardId === board.id)) void updateBoard(guild, board.id)
  }
}

// ── drawing ──────────────────────────────────────────────────────────────────

/** The board's message, with the list added at the end when it doesn't say where the list goes. */
function withEntries(spec: MessageSpec): MessageSpec {
  const uses = (t: string) => /\$\{\s*entries\b/.test(t)
  const e = spec.embed
  if (uses(spec.content) || (e && (uses(e.description) || e.fields.some((f) => uses(f.value))))) return spec
  if (!e) return { ...spec, content: `${spec.content}\n\n\${entries}`.trim() }
  return { ...spec, embed: { ...e, description: `${e.description}\n\n\${entries}`.trim() } }
}

/** Draw a board again, after whatever is happening to it now. */
export function updateBoard(guild: Guild, id: number): Promise<void> {
  return enqueue(id, async () => {
    const board = (await getConfig(guild.id)).starboards.find((s) => s.id === id)
    if (board?.enabled && board.mode === 'board') await drawBoard(guild, board)
  })
}

/** Update the board's message, or post it when there is none yet. */
async function drawBoard(guild: Guild, board: StarboardConfig): Promise<void> {
  const channel = guild.channels.cache.get(board.channelId)
  if (!channel?.isTextBased()) return
  const top = await prisma.starredMessage.findMany({
    where: { starboardId: board.id, count: { gte: board.threshold } },
    orderBy: [{ count: 'desc' }, { createdAt: 'asc' }],
    take: board.size,
  })
  const star = { emoji: board.emoji, threshold: String(board.threshold) }
  const server = serverValues(guild)
  const entries = top.map((row, i) => {
    const values = row.values as Values
    const content = clip((values['message.content'] ?? '').replace(/\s*\n\s*/g, ' '), 250)
    return clip(render(board.entry, { ...server, ...values, ...star, 'message.content': content, count: String(row.count), rank: String(i + 1) }), 800)
  })
  // A list that is cut off in the middle of a link looks broken, so leave out whole messages instead.
  while (entries.join('\n\n').length > 3500) entries.pop()
  const built = buildMessage(withEntries(board.message), {
    ...server,
    ...channelValues(channel),
    ...star,
    entries: entries.join('\n\n') || `Nothing here yet. The first message with ${board.threshold} ${board.emoji} gets this place.`,
  })

  try {
    if (board.messageId) {
      const gone = await channel.messages.edit(board.messageId, { ...built, content: built.content ?? null }).then(
        () => false,
        (err) => {
          if (codeOf(err) === UNKNOWN_MESSAGE) return true
          throw err
        },
      )
      if (!gone) return
    }
    const sent = await channel.send(built)
    await prisma.starboard.updateMany({ where: { id: board.id }, data: { messageId: sent.id } })
    board.messageId = sent.id
    dropConfig(guild.id)
  } catch (err) {
    console.warn(`Can't update starboard ${board.id} in #${channel.name} (${guild.name}):`, (err as Error).message)
  }
}

/** Count what is on the boards again: reactions may have changed while the bot was off. */
async function refreshStarboards(client: Client): Promise<void> {
  const boards = await prisma.starboard.findMany({ where: { enabled: true, mode: 'board' }, select: { id: true, guildId: true, size: true } })
  for (const { id, guildId, size } of boards) {
    const guild = client.guilds.cache.get(guildId)
    if (!guild) continue
    const rows = await prisma.starredMessage.findMany({ where: { starboardId: id }, orderBy: { count: 'desc' }, take: size })
    for (const row of rows) {
      await enqueue(id, async () => {
        const board = (await getConfig(guildId)).starboards.find((s) => s.id === id)
        if (board) await recount(guild, board, row.channelId, row.messageId)
      })
    }
  }
}

const reactionsChanged = (message: Message | PartialMessage, key?: string) =>
  message.guild ? onReactionChange(message.guild, message.channelId, message.id, key) : undefined

export const starboards = defineSystem({
  onReady: refreshStarboards,
  onReaction: (message, key) => reactionsChanged(message, key),
  onReactionsCleared: reactionsChanged,
  onMessagesDeleted: forget,
})
