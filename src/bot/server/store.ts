/**
 * Every change to a server's logging, greetings, auto responses, starboards and saved embeds. Used by the
 * dashboard and by commands, so nothing given to these functions is trusted. They throw SettingError for
 * what the user can fix.
 */
import { ChannelType, PermissionFlagsBits, type Guild, type GuildTextBasedChannel } from 'discord.js'
import { Prisma } from '@/generated/prisma/client'
import { prisma } from '@/lib/prisma'
import { embedMessage, textMessage, type MessageSpec } from '@/lib/message-spec'
import { CONTEXTS } from '@/lib/template'
import { findLogEvent, LOG_EVENTS } from '@/bot/logging/events'
import { SettingError } from '@/bot/settings/builder'
import { dropConfig, emojiKey, getConfig, NO_LOGGING, type AutoResponseConfig, type GreetingConfig, type GreetingKind, type LoggingConfig, type MatchKind, type StarboardConfig } from './config'
import { checkPattern } from './pattern'
import { updateBoard } from './starboards'
import { buildMessage, channelValues, parseSpec, parseTemplate, serverValues } from './messages'

// ── checks ───────────────────────────────────────────────────────────────────

export const POSTABLE = [ChannelType.GuildText, ChannelType.GuildAnnouncement, ChannelType.GuildVoice] as const

/** A channel of the server the bot can post embeds in. */
export function postable(guild: Guild, raw: unknown, what = 'channel'): GuildTextBasedChannel {
  const channel = typeof raw === 'string' ? guild.channels.cache.get(raw) : undefined
  if (!channel || !(POSTABLE as readonly ChannelType[]).includes(channel.type)) throw new SettingError(`Choose a ${what} in this server.`)
  const me = guild.members.me
  if (!me || !channel.permissionsFor(me).has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.EmbedLinks])) {
    throw new SettingError(`Tutla Assistant can't post in #${channel.name}. Let it view the channel, send messages and embed links there.`)
  }
  return channel as GuildTextBasedChannel
}

const object = (raw: unknown) => (raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {})

const strings = (raw: unknown, max: number): string[] => {
  const list = Array.isArray(raw) ? [...new Set(raw.filter((x): x is string => typeof x === 'string'))] : []
  if (list.length > max) throw new SettingError(`Choose at most ${max}.`)
  return list
}

const whole = (raw: unknown, min: number, max: number, name: string): number => {
  const n = typeof raw === 'string' && raw.trim() ? Number(raw) : raw
  if (typeof n !== 'number' || !Number.isInteger(n) || n < min || n > max) throw new SettingError(`${name} has to be a whole number from ${min} to ${max}.`)
  return n
}

const json = (value: unknown) => value as Prisma.InputJsonValue

/** Save, then let the bot see the change. */
async function saved<T>(guild: Guild, write: Promise<T>): Promise<T> {
  const result = await write
  dropConfig(guild.id)
  return result
}

// ── logging ──────────────────────────────────────────────────────────────────

export async function saveLogging(guild: Guild, raw: unknown): Promise<LoggingConfig> {
  const input = object(raw)
  const now = (await getConfig(guild.id)).logging
  const next: LoggingConfig = { ...NO_LOGGING, ...now }

  // Channels that were already chosen may have been deleted since. Only check the new ones.
  if ('channelId' in input) next.channelId = input.channelId ? (input.channelId === now.channelId ? now.channelId : postable(guild, input.channelId).id) : null
  if ('largeAvatars' in input) next.largeAvatars = input.largeAvatars === true
  if ('ignoredChannels' in input) {
    next.ignoredChannels = strings(input.ignoredChannels, 100).filter((id) => guild.channels.cache.has(id))
  }
  if ('events' in input) {
    next.events = {}
    for (const [key, value] of Object.entries(object(input.events))) {
      const event = findLogEvent(key)
      if (!event || typeof value !== 'string') throw new SettingError('Unknown event.')
      if (value === (event.noisy ? 'off' : 'on')) continue // the default
      next.events[key] = value === 'on' || value === 'off' || value === now.events[key] ? value : postable(guild, value, `channel for "${event.label}"`).id
    }
  }
  const data = { ...next, events: json(next.events), ignoredChannels: json(next.ignoredChannels) }
  await saved(guild, prisma.serverLogging.upsert({ where: { guildId: guild.id }, update: data, create: { guildId: guild.id, ...data } }))
  return next
}

/** Change one event, or all of them. */
export async function setLogEvent(guild: Guild, key: string, setting: string): Promise<void> {
  const { events } = (await getConfig(guild.id)).logging
  const changed = key === 'all' ? Object.fromEntries(LOG_EVENTS.map((e) => [e.key, setting])) : { ...events, [key]: setting }
  await saveLogging(guild, { events: changed })
}

// ── welcome and leave ────────────────────────────────────────────────────────

export const DEFAULT_GREETING: Record<GreetingKind, MessageSpec> = {
  welcome: embedMessage(
    { title: 'Welcome to ${server.name}!', description: 'Hi ${user.mention}, good to have you here. You are member number ${server.memberCount}.', thumbnail: '${user.avatar}' },
    '${user.mention}',
  ),
  leave: textMessage('**${user.name}** (${user.username}) has left the server. We are now ${server.memberCount} members.'),
}

export async function saveGreeting(guild: Guild, kind: unknown, raw: unknown): Promise<GreetingConfig> {
  if (kind !== 'welcome' && kind !== 'leave') throw new SettingError('Choose welcome or leave.')
  const input = object(raw)
  const now = (await getConfig(guild.id)).greetings[kind]
  const next: GreetingConfig = now ?? { enabled: true, channelId: null, message: DEFAULT_GREETING[kind], dm: null, roleIds: [], bots: false }
  const merged: GreetingConfig = { ...next }

  if ('enabled' in input) merged.enabled = input.enabled === true
  if ('bots' in input) merged.bots = input.bots === true
  if ('channelId' in input) merged.channelId = input.channelId ? (input.channelId === next.channelId ? next.channelId : postable(guild, input.channelId).id) : null
  if ('message' in input) merged.message = parseSpec(input.message, kind)
  if (kind === 'welcome' && 'dm' in input) merged.dm = input.dm ? parseSpec(input.dm, kind) : null
  if (kind === 'welcome' && 'roleIds' in input) {
    merged.roleIds = strings(input.roleIds, 10)
    for (const id of merged.roleIds.filter((id) => !next.roleIds.includes(id))) {
      const role = guild.roles.cache.get(id)
      if (!role || role.id === guild.id || role.managed) throw new SettingError('One of those roles can\'t be given to members.')
      if (!role.editable) throw new SettingError(`Tutla Assistant can't give @${role.name}. Let it manage roles, and put its own role above that one.`)
      // Otherwise the dashboard would let people without any permissions make everyone who joins an admin.
      if (role.permissions.any([PermissionFlagsBits.Administrator, PermissionFlagsBits.ManageGuild, PermissionFlagsBits.ManageRoles, PermissionFlagsBits.BanMembers, PermissionFlagsBits.KickMembers, PermissionFlagsBits.ManageChannels, PermissionFlagsBits.ManageWebhooks])) {
        throw new SettingError(`@${role.name} can moderate the server, so it can't be given to everyone who joins.`)
      }
    }
  }
  const data = { ...merged, message: json(merged.message), dm: merged.dm ? json(merged.dm) : Prisma.DbNull, roleIds: json(merged.roleIds) }
  await saved(guild, prisma.serverGreeting.upsert({ where: { guildId_kind: { guildId: guild.id, kind } }, update: data, create: { guildId: guild.id, kind, ...data } }))
  return merged
}

// ── auto responses ───────────────────────────────────────────────────────────

export const MAX_RESPONSES = 50
export const MAX_TRIGGER = 500
const MATCHES: readonly MatchKind[] = ['contains', 'word', 'starts', 'exact', 'regex']

export async function saveAutoResponse(guild: Guild, id: unknown, raw: unknown): Promise<AutoResponseConfig> {
  const input = object(raw)
  const { autoResponses } = await getConfig(guild.id)
  const now = autoResponses.find((r) => r.id === id)
  if (id !== null && !now) throw new SettingError('That auto response no longer exists.')
  if (!now && autoResponses.length >= MAX_RESPONSES) throw new SettingError(`A server can have at most ${MAX_RESPONSES} auto responses.`)

  const value = <K extends keyof AutoResponseConfig>(key: K, fallback: AutoResponseConfig[K]) => (key in input ? input[key] : (now?.[key] ?? fallback))
  const trigger = String(value('trigger', '')).trim()
  if (!trigger || trigger.length > MAX_TRIGGER) throw new SettingError(`The trigger has to be 1 to ${MAX_TRIGGER} characters.`)
  const match = value('match', 'contains') as MatchKind
  if (!MATCHES.includes(match)) throw new SettingError('Choose how the trigger is matched.')
  if (match === 'regex') checkPattern(trigger)
  // In a regex, \\d and \\D are opposites.
  const plain = (t: string) => (match === 'regex' ? t : t.toLowerCase())
  const same = autoResponses.find((r) => r.id !== now?.id && r.match === match && plain(r.trigger) === plain(trigger))
  if (same) throw new SettingError(`There already is an auto response for "${trigger}".`)

  const next = {
    trigger,
    match,
    message: parseSpec(value('message', textMessage('')), 'autoresponder'),
    reply: value('reply', true) === true,
    deleteTrigger: value('deleteTrigger', false) === true,
    cooldown: whole(value('cooldown', 0), 0, 86_400, 'The cooldown'),
    channelIds: strings(value('channelIds', []), 50).filter((c) => guild.channels.cache.has(c)),
    enabled: value('enabled', true) === true,
  }
  const data = { ...next, message: json(next.message), channelIds: json(next.channelIds) }
  const row = await saved(guild, now ? prisma.autoResponse.update({ where: { id: now.id }, data }) : prisma.autoResponse.create({ data: { guildId: guild.id, ...data } }))
  return { id: row.id, ...next }
}

export async function deleteAutoResponse(guild: Guild, id: unknown): Promise<void> {
  if (typeof id !== 'number') throw new SettingError('Unknown auto response.')
  await saved(guild, prisma.autoResponse.deleteMany({ where: { id, guildId: guild.id } }))
}

// ── starboards ───────────────────────────────────────────────────────────────

export const MAX_STARBOARDS = 10

export const DEFAULT_ENTRY = '**#${rank}** ${emoji} **${count}** · ${user.mention} in ${channel.mention}\n${message.content}\n[Go to the message](${message.link})'

export const DEFAULT_STARBOARD: Record<'board' | 'log', MessageSpec> = {
  board: embedMessage({ title: '${emoji} Starboard', description: '${entries}', footer: 'React with ${emoji} to get a message here' }),
  log: embedMessage(
    { authorName: '${user.name}', authorIcon: '${user.avatar}', description: '${message.content}\n\n[Go to the message](${message.link})', image: '${message.image}', timestamp: true },
    '${emoji} **${count}** in ${channel.mention}',
  ),
}

const EMOJI = new RegExp('^\\p{RGI_Emoji}$', 'v')

function parseEmoji(guild: Guild, raw: unknown): { emoji: string; emojiKey: string } {
  const t = typeof raw === 'string' ? raw.trim() : ''
  const id = t.match(/^<a?:\w+:(\d+)>$/)?.[1]
  const custom = guild.emojis.cache.find((e) => e.id === (id ?? t) || e.name === t.replace(/^:|:$/g, ''))
  if (custom) return { emoji: custom.toString(), emojiKey: custom.id }
  if (id) throw new SettingError('That emoji is from another server. Use a standard one, or one of this server.')
  if (!EMOJI.test(t) && !EMOJI.test(`${t}️`)) throw new SettingError('Choose one emoji, like ⭐, or write the name of one of this server\'s emojis.')
  return { emoji: t, emojiKey: emojiKey({ id: null, name: t }) }
}

export async function saveStarboard(guild: Guild, id: unknown, raw: unknown): Promise<StarboardConfig> {
  const input = object(raw)
  const { starboards } = await getConfig(guild.id)
  const now = starboards.find((s) => s.id === id)
  if (id !== null && !now) throw new SettingError('That starboard no longer exists.')
  if (!now && starboards.length >= MAX_STARBOARDS) throw new SettingError(`A server can have at most ${MAX_STARBOARDS} starboards.`)

  const value = <K extends keyof StarboardConfig>(key: K, fallback: StarboardConfig[K]) => (key in input ? input[key] : (now?.[key] ?? fallback))
  const mode = value('mode', 'board')
  if (mode !== 'board' && mode !== 'log') throw new SettingError('Choose a board or a log.')
  const channelId = value('channelId', '') as string
  // A board's message can't be used as a log's, so changing the mode without giving a message starts from the default.
  const message = 'message' in input ? input.message : now?.mode === mode ? now.message : DEFAULT_STARBOARD[mode]
  const next = {
    channelId: channelId === now?.channelId ? channelId : postable(guild, channelId).id,
    ...('emoji' in input || !now ? parseEmoji(guild, input.emoji ?? '⭐') : { emoji: now.emoji, emojiKey: now.emojiKey }),
    threshold: whole(value('threshold', 3), 1, 1000, 'The number of reactions'),
    mode,
    size: whole(value('size', 3), 1, 10, 'The number of messages'),
    message: parseSpec(message, mode === 'board' ? 'starBoard' : 'starLog'),
    entry: parseTemplate(value('entry', DEFAULT_ENTRY), 'starEntry', 1000, 'The text for each message') || DEFAULT_ENTRY,
    selfStar: value('selfStar', false) === true,
    enabled: value('enabled', true) === true,
  } as const
  // The old message can't move to another channel, and what was collected doesn't fit another emoji.
  const moved = !!now && (now.channelId !== next.channelId || now.mode !== mode)
  const restarted = !!now && (now.emojiKey !== next.emojiKey || now.mode !== mode)
  const data = { ...next, message: json(next.message), ...(moved ? { messageId: null } : {}) }
  const row = await saved(
    guild,
    prisma.$transaction(async (tx) => {
      if (restarted) await tx.starredMessage.deleteMany({ where: { starboardId: now.id } })
      return now ? tx.starboard.update({ where: { id: now.id }, data }) : tx.starboard.create({ data: { guildId: guild.id, ...data } })
    }),
  )
  if (moved) await removeBoardMessage(guild, now)
  await updateBoard(guild, row.id)
  return (await getConfig(guild.id)).starboards.find((s) => s.id === row.id) ?? { ...next, id: row.id, messageId: row.messageId }
}

export async function deleteStarboard(guild: Guild, id: unknown): Promise<void> {
  const board = (await getConfig(guild.id)).starboards.find((s) => s.id === id)
  if (!board) throw new SettingError('That starboard no longer exists.')
  await saved(guild, prisma.starboard.deleteMany({ where: { id: board.id, guildId: guild.id } }))
  await removeBoardMessage(guild, board)
}

/** A board that is no longer updated would only be confusing. */
async function removeBoardMessage(guild: Guild, board: StarboardConfig) {
  const channel = guild.channels.cache.get(board.channelId)
  if (board.messageId && channel?.isTextBased()) await channel.messages.delete(board.messageId).catch(() => null)
}

// ── embeds ───────────────────────────────────────────────────────────────────

export const MAX_EMBEDS = 50

export interface SavedEmbedEntry {
  id: number
  name: string
  message: MessageSpec
}

export async function listEmbeds(guildId: string): Promise<SavedEmbedEntry[]> {
  const rows = await prisma.savedEmbed.findMany({ where: { guildId }, orderBy: { name: 'asc' }, select: { id: true, name: true, message: true } })
  return rows as unknown as SavedEmbedEntry[]
}

/** Save a message under a name. Replaces the one that has the name already. */
export async function saveEmbed(guild: Guild, rawName: unknown, raw: unknown): Promise<SavedEmbedEntry> {
  const name = typeof rawName === 'string' ? rawName.trim() : ''
  if (!name || name.length > 60) throw new SettingError('The name has to be 1 to 60 characters.')
  const message = parseSpec(raw, 'embed')
  const where = { guildId_name: { guildId: guild.id, name } }
  if (!(await prisma.savedEmbed.findUnique({ where })) && (await prisma.savedEmbed.count({ where: { guildId: guild.id } })) >= MAX_EMBEDS) {
    throw new SettingError(`A server can have at most ${MAX_EMBEDS} saved embeds.`)
  }
  const row = await prisma.savedEmbed.upsert({ where, update: { message: json(message) }, create: { guildId: guild.id, name, message: json(message) } })
  return { id: row.id, name, message }
}

export async function deleteEmbed(guild: Guild, id: unknown): Promise<void> {
  if (typeof id !== 'number') throw new SettingError('Unknown embed.')
  await prisma.savedEmbed.deleteMany({ where: { id, guildId: guild.id } })
}

/** Post a message. `sender` fills in ${user…}. Returns the link to it. */
export async function sendEmbed(guild: Guild, channelId: unknown, raw: unknown, { sender = {}, everyone = false }: { sender?: Record<string, string>; everyone?: boolean } = {}): Promise<string> {
  const channel = postable(guild, channelId)
  const spec = parseSpec(raw, 'embed')
  // Someone on the team may not be in the server, or on Discord at all. Then those variables are empty.
  const nothing = Object.fromEntries(CONTEXTS.embed.map((v) => [v.name, '']))
  const message = await channel
    .send(buildMessage(spec, { ...nothing, ...serverValues(guild), ...channelValues(channel), ...sender }, { everyone, ping: [...spec.content.matchAll(/<@!?(\d+)>/g)].map((m) => m[1]).slice(0, 100) }))
    .catch((err: Error) => {
      throw new SettingError(`Discord didn't accept the message: ${err.message.slice(0, 200)}`)
    })
  return message.url
}
