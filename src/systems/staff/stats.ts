/** Counting what staff do, and their scores. */
import type { Guild, GuildMember } from 'discord.js'
import { prisma } from '@/lib/database/prisma'
import { serverHasPremium } from '@/lib/discord/servers'
import { Cooldowns } from '@/bot/helpers/timing'
import { staffSetup, staffStatus } from './staff'
import type { CaseType, StaffSettings } from './types'

export const DAY = 86_400_000

/** Midnight UTC of a date. */
export const dayOf = (d: Date = new Date()) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()))

/** The points a metric is worth, by the server's settings. */
export function pointsFor(settings: StaffSettings, metric: string, channelId?: string | null): number {
  const p = settings.points
  if (metric.startsWith('case:')) return p.cases[metric.slice(5) as CaseType] ?? 0
  switch (metric) {
    case 'messages': {
      if (channelId && p.ignoredChannels.includes(channelId)) return 0
      return p.channels.find((c) => c.channelId === channelId)?.points ?? p.message
    }
    case 'voice': return p.voiceMinute
    case 'support': return p.support
    case 'ticketsClaimed': return p.ticketClaim
    case 'ticketsClosed': return p.ticketClose
    case 'applications': return p.application
    case 'giveaways': return p.giveaway
    case 'tasks': return p.task
    case 'duty': return p.dutyMinute
    case 'pardoned': return p.pardoned
    default: return 0
  }
}

/** Whether staff are measured in a server: it is on, and the server has premium. */
export async function measuring(guild: Guild): Promise<StaffSettings | null> {
  const { settings } = await staffSetup(guild.id)
  if (!settings.enabled) return null
  return (await serverHasPremium(guild)).active ? settings : null
}

interface TrackOptions {
  count?: number
  /** Instead of the points of the metric. */
  points?: number
  channelId?: string | null
  /** The member is known to be staff, so it isn't checked. For when they may have left, like a pardoned case. */
  trusted?: boolean
}

/** Count something a staff member did. Does nothing for members who aren't staff, or where staff aren't measured. */
export async function track(guild: Guild, who: GuildMember | string, metric: string, { count = 1, points, channelId, trusted = false }: TrackOptions = {}): Promise<void> {
  const settings = await measuring(guild)
  if (!settings) return
  const userId = typeof who === 'string' ? who : who.id
  if (!trusted) {
    const member = typeof who === 'string' ? await guild.members.fetch(who).catch(() => null) : who
    if (!member || member.user.bot) return
    const status = await staffStatus(member)
    if (!status.staff || status.adminOnly) return
  }
  const worth = points ?? pointsFor(settings, metric, channelId) * count
  const day = dayOf()
  await prisma.staffStat.upsert({
    where: { guildId_userId_day_metric: { guildId: guild.id, userId, day, metric } },
    update: { count: { increment: count }, points: { increment: worth } },
    create: { guildId: guild.id, userId, day, metric, count, points: worth },
  })
  await prisma.staffMember.upsert({
    where: { guildId_userId: { guildId: guild.id, userId } },
    update: { lastActiveAt: new Date() },
    create: { guildId: guild.id, userId, lastActiveAt: new Date() },
  })
}

/** Errors in counting shouldn't break what was counted. */
export const trackSafely = (...args: Parameters<typeof track>) =>
  void track(...args).catch((err) => console.error(`Counting ${args[2]} for staff failed:`, err))

const messageCooldowns = new Cooldowns()

/** A message of a staff member, at most one every `messageCooldown` seconds. */
export async function trackMessage(member: GuildMember, channelId: string): Promise<void> {
  const settings = await measuring(member.guild)
  if (!settings) return
  const key = `${member.guild.id}:${member.id}`
  if (messageCooldowns.left(key)) return
  if (settings.points.messageCooldown) messageCooldowns.start(key, settings.points.messageCooldown * 1000)
  await track(member.guild, member, 'messages', { channelId })
}

/** Points of each staff member from `from` up to now. */
export async function scores(guildId: string, from: Date, to: Date = new Date(Date.now() + DAY)): Promise<Map<string, number>> {
  const rows = await prisma.staffStat.groupBy({ by: ['userId'], where: { guildId, day: { gte: dayOf(from), lt: to } }, _sum: { points: true } })
  return new Map(rows.map((r) => [r.userId, Math.round((r._sum.points ?? 0) * 10) / 10]))
}

/** How often each metric happened, for each staff member. */
export async function countsByUser(guildId: string, from: Date, to: Date = new Date(Date.now() + DAY)): Promise<Map<string, Record<string, number>>> {
  const rows = await prisma.staffStat.groupBy({ by: ['userId', 'metric'], where: { guildId, day: { gte: dayOf(from), lt: to } }, _sum: { count: true } })
  const out = new Map<string, Record<string, number>>()
  for (const r of rows) {
    const counts = out.get(r.userId) ?? {}
    counts[r.metric] = r._sum.count ?? 0
    out.set(r.userId, counts)
  }
  return out
}

/** The start of the scoring window. */
export const windowStart = (settings: StaffSettings, now = new Date()) => new Date(dayOf(now).getTime() - (settings.window - 1) * DAY)

/** The quota period that `now` is in: weeks start on Monday, in UTC. */
export function periodOf(period: 'week' | 'month', now = new Date()): { start: Date; end: Date; key: string } {
  if (period === 'month') {
    const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))
    const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1))
    return { start, end, key: `m${start.toISOString().slice(0, 7)}` }
  }
  const day = dayOf(now)
  const start = new Date(day.getTime() - ((day.getUTCDay() + 6) % 7) * DAY)
  return { start, end: new Date(start.getTime() + 7 * DAY), key: `w${start.toISOString().slice(0, 10)}` }
}

/** A quota's metric for one person: points, all cases, or a metric. */
export function quotaValue(metric: string, counts: Record<string, number>, points: number): number {
  if (metric === 'points') return points
  if (metric === 'cases') return Object.entries(counts).filter(([k]) => k.startsWith('case:')).reduce((n, [, v]) => n + v, 0)
  return counts[metric] ?? 0
}
