/** What the staff pages of the dashboard show. */
import type { Guild, GuildMember } from 'discord.js'
import { prisma } from '@/lib/database/prisma'
import { progressOf, quotaCounts, rankRole } from './ladder'
import { staffSetup, staffMembers, staffStatus, type StaffSetup } from './staff'
import { countsByUser, DAY, dayOf, scores, windowStart } from './stats'
import type { Badge, LadderRole, StaffProfile, StaffRow, SuggestionView, TaskView } from './types'

/** The staff roles with what the dashboard needs about them. */
export async function ladderRoles(guild: Guild): Promise<LadderRole[]> {
  const setup = await staffSetup(guild.id)
  return setup.roles.map((r) => {
    const role = guild.roles.cache.get(r.roleId)
    return { ...r, name: role?.name ?? 'Deleted role', color: role?.hexColor ?? '#99aab5', members: role?.members.size ?? 0 }
  })
}

async function memberInfo(guildId: string) {
  const [rows, shifts] = await Promise.all([
    prisma.staffMember.findMany({ where: { guildId } }),
    prisma.staffShift.findMany({ where: { guildId, end: null }, select: { userId: true } }),
  ])
  return { info: new Map(rows.map((r) => [r.userId, r])), onDuty: new Set(shifts.map((s) => s.userId)) }
}

function rowOf(setup: StaffSetup, member: GuildMember, points: number, previous: number, counts: Record<string, number>, info: Awaited<ReturnType<typeof memberInfo>>): StaffRow {
  const rank = rankRole(setup, member)
  const me = info.info.get(member.id)
  const now = new Date()
  const onLoa = !!me?.loaUntil && me.loaUntil > now && !me.loaPending
  return {
    userId: member.id,
    name: member.displayName,
    avatarUrl: member.displayAvatarURL({ size: 64 }),
    rankRoleId: rank?.roleId ?? null,
    points,
    previous,
    counts,
    atRisk: !onLoa && rank?.keepAt != null && points < rank.keepAt,
    onLoa,
    onDuty: info.onDuty.has(member.id),
    onProbation: !!me?.probationUntil && me.probationUntil > now,
    since: (me?.since ?? member.joinedAt ?? now).toISOString(),
  }
}

/** Everyone on the staff, with their score. */
export async function staffOverview(guild: Guild): Promise<StaffRow[]> {
  const setup = await staffSetup(guild.id)
  const start = windowStart(setup.settings)
  const before = new Date(start.getTime() - setup.settings.window * DAY)
  const [members, now, then, counts, info] = await Promise.all([
    staffMembers(guild), scores(guild.id, start), scores(guild.id, before, start), countsByUser(guild.id, start), memberInfo(guild.id),
  ])
  return members
    .map((m) => rowOf(setup, m, now.get(m.id) ?? 0, then.get(m.id) ?? 0, counts.get(m.id) ?? {}, info))
    .sort((a, b) => b.points - a.points)
}

/** Badges from what someone did in all time. */
async function badgesOf(guildId: string, userId: string): Promise<Badge[]> {
  const [totals, days] = await Promise.all([
    prisma.staffStat.groupBy({ by: ['metric'], where: { guildId, userId }, _sum: { count: true } }),
    prisma.staffStat.findMany({ where: { guildId, userId, day: { gte: new Date(Date.now() - 400 * DAY) } }, select: { day: true }, distinct: ['day'], orderBy: { day: 'desc' } }),
  ])
  const total = (match: (m: string) => boolean) => totals.filter((t) => match(t.metric)).reduce((n, t) => n + (t._sum.count ?? 0), 0)
  const cases = total((m) => m.startsWith('case:'))
  // Days in a row up to today or yesterday.
  let streak = 0
  let expect = dayOf().getTime()
  for (const { day } of days) {
    const t = day.getTime()
    if (t === expect || (streak === 0 && t === expect - DAY)) {
      streak++
      expect = t - DAY
    } else if (t < expect) break
  }
  const badges: Badge[] = []
  const add = (ok: boolean, id: string, label: string, description: string) => ok && badges.push({ id, label, description })
  add(cases >= 1, 'first-case', 'First case', 'Handled their first case')
  add(cases >= 100, 'cases-100', '100 cases', 'Handled 100 cases')
  add(cases >= 1000, 'cases-1000', '1,000 cases', 'Handled 1,000 cases')
  add(total((m) => m === 'support') >= 50, 'helper-50', 'Helping hand', 'Sent 50 support messages')
  add(total((m) => m.startsWith('tickets')) >= 50, 'tickets-50', 'Ticket master', 'Claimed or closed 50 tickets')
  add(total((m) => m === 'messages') >= 1000, 'chatty', 'Always around', 'Sent 1,000 messages that counted')
  add(total((m) => m === 'giveaways') >= 10, 'host', 'Host', 'Hosted 10 giveaways')
  add(streak >= 7, 'streak-7', 'Week streak', 'Active 7 days in a row')
  add(streak >= 30, 'streak-30', 'Month streak', 'Active 30 days in a row')
  return badges
}

/** All about one staff member. Null when they aren't staff. */
export async function staffProfile(guild: Guild, userId: string): Promise<StaffProfile | null> {
  const setup = await staffSetup(guild.id)
  const member = await guild.members.fetch(userId).catch(() => null)
  if (!member) return null
  const status = await staffStatus(member)
  if (!status.staff) return null
  const start = windowStart(setup.settings)
  const before = new Date(start.getTime() - setup.settings.window * DAY)
  const [now, then, counts, info, daily, events, reviews, badges, quota] = await Promise.all([
    scores(guild.id, start), scores(guild.id, before, start), countsByUser(guild.id, start), memberInfo(guild.id),
    prisma.staffStat.groupBy({ by: ['day'], where: { guildId: guild.id, userId, day: { gte: start } }, _sum: { points: true }, orderBy: { day: 'asc' } }),
    prisma.staffEvent.findMany({ where: { guildId: guild.id, userId }, orderBy: { createdAt: 'desc' }, take: 30 }),
    prisma.staffReview.findMany({ where: { guildId: guild.id, userId }, orderBy: { createdAt: 'desc' }, take: 20 }),
    setup.settings.awards.badges ? badgesOf(guild.id, userId) : Promise.resolve([]),
    quotaCounts(guild.id, setup.settings.quotas.period),
  ])
  const points = now.get(userId) ?? 0
  const row = rowOf(setup, member, points, then.get(userId) ?? 0, counts.get(userId) ?? {}, info)
  const me = info.info.get(userId)
  const byDay = new Map(daily.map((d) => [d.day.toISOString().slice(0, 10), d._sum.points ?? 0]))
  const days = Array.from({ length: setup.settings.window }, (_, i) => new Date(start.getTime() + i * DAY).toISOString().slice(0, 10))
  const rating = reviews.length ? Math.round((reviews.reduce((n, r) => n + r.rating, 0) / reviews.length) * 10) / 10 : null
  return {
    ...row,
    progress: progressOf(setup, member, points, quota.counts.get(userId) ?? {}, quota.points.get(userId) ?? 0),
    daily: days.map((day) => ({ day, points: Math.round((byDay.get(day) ?? 0) * 10) / 10 })),
    badges,
    events: events.map((e) => ({ id: e.id, kind: e.kind, actorId: e.actorId, data: e.data as Record<string, unknown>, createdAt: e.createdAt.toISOString() })),
    reviews: reviews.map((r) => ({ rating: r.rating, comment: r.comment, source: r.source, createdAt: r.createdAt.toISOString() })),
    rating,
    loaUntil: me?.loaUntil?.toISOString() ?? null,
    loaReason: me?.loaReason ?? null,
    adminNotes: me?.adminNotes ?? '',
    roleIds: status.roleIds,
    permissions: [...status.permissions],
  }
}

export async function listTasks(guildId: string): Promise<TaskView[]> {
  const rows = await prisma.staffTask.findMany({ where: { guildId }, orderBy: [{ dueAt: 'asc' }, { id: 'desc' }], take: 100 })
  return rows.map((t) => ({ id: t.id, title: t.title, description: t.description, userId: t.userId, roleId: t.roleId, dueAt: t.dueAt?.toISOString() ?? null, doneBy: (t.doneBy as string[]) ?? [] }))
}

/** Tasks that are for this member. */
export const tasksFor = (tasks: TaskView[], member: GuildMember) =>
  tasks.filter((t) => (t.userId ? t.userId === member.id : t.roleId ? member.roles.cache.has(t.roleId) : true))

export async function openSuggestions(guild: Guild): Promise<SuggestionView[]> {
  const rows = await prisma.staffSuggestion.findMany({ where: { guildId: guild.id, status: 'open' }, orderBy: { createdAt: 'desc' }, take: 50 })
  return rows.map((s) => ({
    id: s.id, userId: s.userId, name: guild.members.cache.get(s.userId)?.displayName ?? 'Former member', kind: s.kind as 'promote' | 'demote',
    fromRoleId: s.fromRoleId, toRoleIds: (s.toRoleIds as string[]) ?? [], points: s.points, createdAt: s.createdAt.toISOString(),
  }))
}

/** Rows for a CSV file. */
export async function staffCsv(guild: Guild): Promise<string> {
  const rows = await staffOverview(guild)
  const metrics = [...new Set(rows.flatMap((r) => Object.keys(r.counts)))].sort()
  const cell = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`
  const head = ['User ID', 'Name', 'Rank', 'Points', 'Points before', 'At risk', 'On leave', ...metrics]
  return [head, ...rows.map((r) => [r.userId, r.name, (r.rankRoleId && guild.roles.cache.get(r.rankRoleId)?.name) || '', r.points, r.previous, r.atRisk, r.onLoa, ...metrics.map((m) => r.counts[m] ?? 0)])]
    .map((line) => line.map(cell).join(','))
    .join('\n')
}
