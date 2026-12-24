/** Giveaways: members press a button to enter, and winners are drawn when the time is up. */
import { ButtonBuilder, ButtonStyle, time, TimestampStyles, type ButtonInteraction, type Client, type Guild } from 'discord.js'
import type { Giveaway } from '@/generated/prisma/client'
import { SettingError, refused } from '@/systems/settings/builder'
import { infoEmbed, num } from '@/bot/helpers/embeds'
import { CommandError } from '@/bot/helpers/errors'
import { NO_PINGS, hidden, row } from '@/bot/helpers/replies'
import type { GiveawayEntryView } from './types'
import { prisma } from '@/lib/database/prisma'
import { trackSafely } from '@/systems/staff/stats'
import { json, knownRoles, line, object, postable, whole } from '@/systems/shared/input'
import { defineSystem, HOUR, SECOND } from '@/systems/shared/system'

export const MAX_RUNNING = 25
export const MAX_WINNERS = 20
const MAX_MINUTES = 60 * 24 * 60

const roles = (g: Giveaway) => g.requiredRoleIds as string[]
const winnersOf = (g: Giveaway) => g.winnerIds as string[]
const mentions = (ids: string[]) => ids.map((id) => `<@${id}>`).join(', ')

/** Minutes in something like "90m", "2h 30m" or "1d". */
export function parseDuration(text: string): number {
  const units: Record<string, number> = { m: 1, h: 60, d: 1440, w: 10_080 }
  const parts = [...text.toLowerCase().matchAll(/(\d+)\s*(m|h|d|w)[a-z]*/g)]
  const rest = text.toLowerCase().replace(/(\d+)\s*(m|h|d|w)[a-z]*/g, '').replace(/[\s,]|and/g, '')
  if (!parts.length || rest) throw new SettingError('Write how long it takes like 30m, 2h or 1d 12h.')
  return parts.reduce((sum, [, n, unit]) => sum + Number(n) * units[unit], 0)
}

// ── the message ──────────────────────────────────────────────────────────────

function giveawayMessage(g: Giveaway, entries: number) {
  const ended = !!g.endedAt
  const won = winnersOf(g)
  const embed = infoEmbed(g.prize).setDescription(
    [
      g.description && `${g.description}\n`,
      `${ended ? 'Ended' : 'Ends'}: ${time(ended ? g.endedAt! : g.endsAt, TimestampStyles.RelativeTime)} (${time(ended ? g.endedAt! : g.endsAt, TimestampStyles.ShortDateTime)})`,
      `Hosted by: ${g.hostId ? `<@${g.hostId}>` : g.hostName}`,
      roles(g).length && `Needs ${roles(g).length > 1 ? 'one of these roles' : 'this role'}: ${roles(g).map((id) => `<@&${id}>`).join(', ')}`,
      ended ? `Winner${won.length === 1 ? '' : 's'}: ${won.length ? mentions(won) : 'nobody'}` : `Winners: ${g.winners}`,
    ].filter(Boolean).join('\n'),
  )
  const button = new ButtonBuilder().setCustomId(`giveaway:enter:${g.id}`).setEmoji('🎉').setLabel(num(entries)).setStyle(ended ? ButtonStyle.Secondary : ButtonStyle.Primary).setDisabled(ended)
  return {
    content: ended ? '🎉 **Giveaway ended** 🎉' : '🎉 **Giveaway** 🎉',
    embeds: [embed],
    components: [row(button)],
    allowedMentions: NO_PINGS,
  }
}

const countEntries = (giveawayId: number) => prisma.giveawayEntry.count({ where: { giveawayId } })

const channelOf = (client: Client, g: Giveaway) => {
  const channel = client.channels.cache.get(g.channelId)
  return channel?.isTextBased() && !channel.isDMBased() ? channel : undefined
}

async function redraw(client: Client, id: number) {
  const g = await prisma.giveaway.findUnique({ where: { id } })
  if (g?.messageId) await channelOf(client, g)?.messages.edit(g.messageId, giveawayMessage(g, await countEntries(id))).catch(() => null)
}

// ── running one ──────────────────────────────────────────────────────────────

export interface Host {
  id: string | null
  name: string
}

export async function startGiveaway(guild: Guild, raw: unknown, host: Host): Promise<Giveaway> {
  const input = object(raw)
  const channel = postable(guild, input.channelId)
  if ((await prisma.giveaway.count({ where: { guildId: guild.id, endedAt: null } })) >= MAX_RUNNING) throw new SettingError(`A server can have at most ${MAX_RUNNING} giveaways at once.`)
  const description = typeof input.description === 'string' ? input.description.trim() : ''
  if (description.length > 1500) throw new SettingError('The description can be at most 1,500 characters.')
  const data = {
    prize: line(input.prize, 1, 200, 'The prize'),
    description,
    winners: whole(input.winners, 1, MAX_WINNERS, 'The number of winners'),
    requiredRoleIds: json(knownRoles(guild, input.requiredRoleIds)),
    endsAt: new Date(Date.now() + whole(input.minutes, 1, MAX_MINUTES, 'The number of minutes') * 60_000),
  }
  const g = await prisma.giveaway.create({ data: { guildId: guild.id, channelId: channel.id, hostId: host.id, hostName: host.name, ...data } })
  try {
    const message = await channel.send(giveawayMessage(g, 0))
    if (host.id) trackSafely(guild, host.id, 'giveaways')
    return await prisma.giveaway.update({ where: { id: g.id }, data: { messageId: message.id } })
  } catch (err) {
    await prisma.giveaway.delete({ where: { id: g.id } })
    throw refused(err, 'giveaway')
  }
}

async function find(guild: Guild, id: unknown): Promise<Giveaway> {
  const g = typeof id === 'number' && Number.isInteger(id) ? await prisma.giveaway.findFirst({ where: { id, guildId: guild.id } }) : null
  if (!g) throw new SettingError("That giveaway doesn't exist.")
  return g
}

/** Draw winners who are still in the server and still have a role that is needed. */
async function draw(guild: Guild, g: Giveaway, count: number, except: string[]): Promise<string[]> {
  const ids = (await prisma.giveawayEntry.findMany({ where: { giveawayId: g.id, userId: { notIn: except } }, select: { userId: true } })).map((e) => e.userId)
  for (let i = ids.length - 1; i > 0; i--) {
    const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1)
    ;[ids[i], ids[j]] = [ids[j], ids[i]]
  }
  const won: string[] = []
  for (const id of ids) {
    if (won.length >= count) break
    const member = await guild.members.fetch(id).catch(() => null)
    if (member && allowed(g, [...member.roles.cache.keys()])) won.push(id)
  }
  return won
}

const allowed = (g: Giveaway, has: string[]) => !roles(g).length || roles(g).some((id) => has.includes(id))

async function finish(guild: Guild, g: Giveaway): Promise<void> {
  // Two things can end it at the same moment: the clock and a person.
  const { count } = await prisma.giveaway.updateMany({ where: { id: g.id, endedAt: null }, data: { endedAt: new Date() } })
  if (!count) return
  const won = await draw(guild, g, g.winners, [])
  await prisma.giveaway.update({ where: { id: g.id }, data: { winnerIds: json(won) } })
  await redraw(guild.client, g.id)
  await congratulate(guild, g, won, won.length ? `Congratulations ${mentions(won)}! You won **${g.prize}**!` : `Nobody won **${g.prize}**, because there were no entries that count.`)
}

async function congratulate(guild: Guild, g: Giveaway, won: string[], content: string) {
  const reply = g.messageId ? { reply: { messageReference: g.messageId, failIfNotExists: false } } : {}
  await channelOf(guild.client, g)?.send({ content, allowedMentions: { users: won }, ...reply }).catch((err: Error) => console.warn(`Can't announce a giveaway in ${guild.name}:`, err.message))
}

export async function endGiveaway(guild: Guild, id: unknown): Promise<void> {
  const g = await find(guild, id)
  if (g.endedAt) throw new SettingError('That giveaway is already over.')
  await finish(guild, g)
}

export async function rerollGiveaway(guild: Guild, id: unknown, rawCount: unknown = 1): Promise<string[]> {
  const g = await find(guild, id)
  if (!g.endedAt) throw new SettingError("That giveaway isn't over yet.")
  const before = winnersOf(g)
  const won = await draw(guild, g, whole(rawCount, 1, MAX_WINNERS, 'The number of winners'), before)
  if (!won.length) throw new SettingError('Nobody else can win this giveaway.')
  await prisma.giveaway.update({ where: { id: g.id }, data: { winnerIds: json([...before, ...won]) } })
  await redraw(guild.client, g.id)
  await congratulate(guild, g, won, `New winner${won.length === 1 ? '' : 's'}: ${mentions(won)}! You won **${g.prize}**!`)
  return won
}

/** Remove a giveaway and its message, without a winner. */
export async function deleteGiveaway(guild: Guild, id: unknown): Promise<void> {
  const g = await find(guild, id)
  await prisma.giveaway.delete({ where: { id: g.id } })
  if (g.messageId) await channelOf(guild.client, g)?.messages.delete(g.messageId).catch(() => null)
}

export async function listGiveaways(guild: Guild): Promise<GiveawayEntryView[]> {
  const rows = await prisma.giveaway.findMany({ where: { guildId: guild.id }, orderBy: [{ endedAt: { sort: 'desc', nulls: 'first' } }, { endsAt: 'asc' }], take: 50, include: { _count: { select: { entries: true } } } })
  const ids = [...new Set(rows.flatMap(winnersOf))]
  const members = ids.length ? await guild.members.fetch({ user: ids.slice(0, 100), time: 5000 }).catch(() => null) : null
  return rows.map((g) => ({
    id: g.id, prize: g.prize, channelId: g.channelId, winners: g.winners, entries: g._count.entries, hostName: g.hostName,
    endsAt: g.endsAt.toISOString(), endedAt: g.endedAt?.toISOString() ?? null,
    winnerNames: winnersOf(g).map((id) => members?.get(id)?.displayName ?? 'Former member'),
    url: g.messageId ? `https://discord.com/channels/${guild.id}/${g.channelId}/${g.messageId}` : null,
  }))
}

async function runGiveaways(client: Client): Promise<void> {
  for (const g of await prisma.giveaway.findMany({ where: { endedAt: null, endsAt: { lte: new Date() } }, take: 50 })) {
    const guild = client.guilds.cache.get(g.guildId)
    // The server may only be unavailable for a moment, so the giveaway waits for it.
    if (guild?.available) await finish(guild, g).catch((err) => console.error(`Ending giveaway ${g.id} failed:`, err))
  }
}

// ── entering ─────────────────────────────────────────────────────────────────

/** Counts on the buttons are redrawn a little later, so many entries at once are one edit. */
const redraws = new Map<number, NodeJS.Timeout>()

async function onGiveawayButton(i: ButtonInteraction): Promise<void> {
  if (!i.inCachedGuild()) return
  const id = Number(i.customId.split(':')[2])
  const g = await prisma.giveaway.findFirst({ where: { id, guildId: i.guildId } })
  if (!g || g.endedAt || g.endsAt <= new Date()) throw new CommandError('This giveaway is over.')
  const key = { giveawayId: id, userId: i.user.id }
  const { count: left } = await prisma.giveawayEntry.deleteMany({ where: key })
  if (!left) {
    if (!allowed(g, [...i.member.roles.cache.keys()])) throw new CommandError(`You need ${roles(g).length > 1 ? 'one of these roles' : 'this role'} to enter: ${roles(g).map((r) => `<@&${r}>`).join(', ')}`)
    await prisma.giveawayEntry.upsert({ where: { giveawayId_userId: key }, update: {}, create: key })
  }
  await i.reply(hidden(left ? 'You left this giveaway.' : "You're in! Press the button again to leave."))
  if (!redraws.has(id)) redraws.set(id, setTimeout(() => {
    redraws.delete(id)
    void redraw(i.client, id).catch((err) => console.error('Updating a giveaway failed:', err))
  }, 3000))
}

/** Giveaways can be rerolled until a month after they ended. */
const cleanGiveaways = () => prisma.giveaway.deleteMany({ where: { endedAt: { lt: new Date(Date.now() - 30 * 24 * HOUR) } } })

export const giveaways = defineSystem({
  timers: [
    { name: 'Ending giveaways', every: 10 * SECOND, run: runGiveaways },
    { name: 'Cleaning up giveaways', every: HOUR, run: cleanGiveaways },
  ],
  components: { giveaway: async (i) => void (i.isButton() && (await onGiveawayButton(i))) },
})
