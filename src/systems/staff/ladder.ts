/** The staff ladder: where someone is on it, what they need for the next rung, and moving them. */
import { ButtonStyle, type Guild, type GuildMember } from 'discord.js'
import { prisma } from '@/lib/database/prisma'
import { button, NO_PINGS, row } from '@/bot/helpers/replies'
import { infoEmbed } from '@/bot/helpers/embeds'
import { buildMessage, serverValues, userValues } from '@/systems/shared/messages'
import { staffEvent } from './events'
import { staffSetup, staffMembers, type StaffRoleSetup, type StaffSetup } from './staff'
import { countsByUser, DAY, periodOf, quotaValue, scores, windowStart } from './stats'
import type { Progress } from './types'

/** Their most senior role on the ladder, or else their most senior staff role. */
export function rankRole(setup: StaffSetup, member: GuildMember): StaffRoleSetup | null {
  const held = setup.roles.filter((r) => member.roles.cache.has(r.roleId))
  return held.find((r) => r.ladder) ?? held[0] ?? null
}

/** The rungs that come right after a role. For someone not on the ladder yet, the first rungs. */
export function nextRoles(setup: StaffSetup, from: StaffRoleSetup | null): StaffRoleSetup[] {
  const ladder = setup.roles.filter((r) => r.ladder)
  if (!from?.ladder) return ladder.filter((r) => !r.parentIds.length && r.roleId !== from?.roleId)
  return ladder.filter((r) => r.parentIds.includes(from.roleId))
}

/** Where someone goes when they are demoted: the first role their role comes after. */
export const previousRole = (setup: StaffSetup, from: StaffRoleSetup) => setup.roles.find((r) => from.parentIds.includes(r.roleId)) ?? null

export function progressOf(setup: StaffSetup, member: GuildMember, points: number, quotaCounts: Record<string, number>, quotaPoints: number): Progress {
  const rank = rankRole(setup, member)
  const held = setup.roles.filter((r) => member.roles.cache.has(r.roleId))
  const quota: Record<string, number> = {}
  for (const r of held) for (const [metric, n] of Object.entries(r.quota)) quota[metric] = Math.max(quota[metric] ?? 0, n)
  const period = setup.settings.quotas.enabled && Object.keys(quota).length ? periodOf(setup.settings.quotas.period) : null
  return {
    keep: rank?.keepAt != null ? { roleId: rank.roleId, needed: rank.keepAt } : null,
    next: nextRoles(setup, rank).filter((r) => r.promoteAt != null).map((r) => ({ roleId: r.roleId, needed: r.promoteAt! })),
    quota: Object.entries(quota).map(([metric, needed]) => ({ metric, needed, done: quotaValue(metric, quotaCounts, quotaPoints) })),
    quotaPeriod: period && { start: period.start.toISOString(), end: period.end.toISOString() },
  }
}

const name = (guild: Guild, roleId: string | null) => (roleId && guild.roles.cache.get(roleId)?.name) || ''

/** Give someone a new rank, or take one away, and tell them. */
export async function moveRank(guild: Guild, member: GuildMember, kind: 'promote' | 'demote', fromRoleId: string | null, toRoleId: string | null, actorId: string | null, points: number): Promise<void> {
  const setup = await staffSetup(guild.id)
  const { promotions } = setup.settings
  const to = toRoleId ? guild.roles.cache.get(toRoleId) : null
  if (toRoleId && !to?.editable) throw new Error(`can't give @${to?.name ?? 'a deleted role'}`)
  const reason = `${kind === 'promote' ? 'Promoted' : 'Demoted'}${actorId ? ` by ${(await guild.members.fetch(actorId).catch(() => null))?.user.username ?? 'staff'}` : ' by the staff ladder'}`
  if (to) await member.roles.add(to, reason)
  if (fromRoleId && (kind === 'demote' || !promotions.keepOldRole)) await member.roles.remove(fromRoleId, reason).catch(() => null)

  const target = setup.roles.find((r) => r.roleId === toRoleId)
  const from = setup.roles.find((r) => r.roleId === fromRoleId)
  const values = {
    ...serverValues(guild), ...userValues(member.user, member),
    rank: name(guild, toRoleId) || 'no rank', oldRank: name(guild, fromRoleId), points: String(points),
    needed: String((kind === 'promote' ? target?.promoteAt : from?.keepAt) ?? 0),
  }
  const spec = kind === 'promote' ? promotions.promoteMessage : promotions.demoteMessage
  const announce = promotions.announceChannelId ? guild.channels.cache.get(promotions.announceChannelId) : undefined
  if (announce?.isTextBased()) await announce.send(buildMessage(spec, values, { ping: [member.id] })).catch(() => null)
  if (promotions.dm) await member.send(buildMessage(spec, values)).catch(() => null)
  await staffEvent(guild, {
    userId: member.id, actorId, kind,
    data: { from: fromRoleId, to: toRoleId, fromName: name(guild, fromRoleId), toName: name(guild, toRoleId), points },
    text: `${name(guild, fromRoleId) || 'nothing'} → ${name(guild, toRoleId) || 'nothing'} (${points} points)`,
  })
}

/** The message with buttons to approve or deny a suggestion. */
function suggestionMessage(guild: Guild, s: { id: number; userId: string; kind: string; fromRoleId: string | null; toRoleIds: string[]; points: number }, closed?: string) {
  const embed = infoEmbed(s.kind === 'promote' ? 'Promotion suggested' : 'Demotion suggested')
    .setDescription(`<@${s.userId}> has **${s.points}** points.\nFrom: ${s.fromRoleId ? `<@&${s.fromRoleId}>` : 'no rank'}\nTo: ${s.toRoleIds.length ? s.toRoleIds.map((id) => `<@&${id}>`).join(' or ') : 'no rank'}`)
  if (closed) embed.addFields({ name: 'Answer', value: closed })
  const buttons = closed ? [] : [
    row(
      ...s.toRoleIds.slice(0, 4).map((id) => button(`staff:approve:${s.id}:${id}`, `Approve: ${name(guild, id).slice(0, 60) || 'role'}`, ButtonStyle.Success)),
      ...(s.toRoleIds.length ? [] : [button(`staff:approve:${s.id}:none`, 'Approve', ButtonStyle.Success)]),
      button(`staff:deny:${s.id}`, 'Deny', ButtonStyle.Danger),
    ),
  ]
  return { embeds: [embed], components: buttons, allowedMentions: NO_PINGS }
}

/** Approve or deny a suggestion. `toRoleId` picks the branch. */
export async function decideSuggestion(guild: Guild, id: number, approve: boolean, toRoleId: string | null, actor: GuildMember): Promise<string> {
  const s = await prisma.staffSuggestion.findFirst({ where: { id, guildId: guild.id } })
  if (!s || s.status !== 'open') return 'Somebody has already answered this.'
  const toRoleIds = (s.toRoleIds as string[]) ?? []
  if (approve && toRoleId && !toRoleIds.includes(toRoleId)) return 'That role is not one of the choices.'
  const { count } = await prisma.staffSuggestion.updateMany({ where: { id, status: 'open' }, data: { status: approve ? 'approved' : 'denied', decidedBy: actor.id, decidedAt: new Date() } })
  if (!count) return 'Somebody has already answered this.'
  const view = { ...s, toRoleIds }
  if (approve) {
    const member = await guild.members.fetch(s.userId).catch(() => null)
    if (!member) {
      await prisma.staffSuggestion.update({ where: { id }, data: { status: 'gone' } })
      return 'They are no longer in the server.'
    }
    await moveRank(guild, member, s.kind as 'promote' | 'demote', s.fromRoleId, toRoleId, actor.id, s.points)
  }
  await editSuggestion(guild, view, `${approve ? 'Approved' : 'Denied'} by ${actor}${approve && toRoleId ? `: <@&${toRoleId}>` : ''}`)
  return approve ? 'Done.' : 'Denied.'
}

async function editSuggestion(guild: Guild, s: { id: number; userId: string; kind: string; fromRoleId: string | null; toRoleIds: string[]; points: number; channelId: string | null; messageId: string | null }, closed: string) {
  if (!s.channelId || !s.messageId) return
  const channel = guild.channels.cache.get(s.channelId)
  if (!channel?.isTextBased()) return
  const message = await channel.messages.fetch(s.messageId).catch(() => null)
  await message?.edit(suggestionMessage(guild, s, closed)).catch(() => null)
}

/** Suggest promotions and demotions, or make the ones that don't need approval. Runs every hour. */
export async function evaluateLadder(guild: Guild): Promise<void> {
  const setup = await staffSetup(guild.id)
  const { settings } = setup
  const { promotions } = settings
  if (!settings.enabled || (promotions.mode === 'off' && promotions.demotions === 'off') || !setup.roles.some((r) => r.ladder)) return
  const [members, points, open, recent, loa] = await Promise.all([
    staffMembers(guild),
    scores(guild.id, windowStart(settings)),
    prisma.staffSuggestion.findMany({ where: { guildId: guild.id, status: 'open' }, select: { userId: true } }),
    prisma.staffSuggestion.findMany({ where: { guildId: guild.id, status: 'denied', decidedAt: { gte: new Date(Date.now() - promotions.cooldownDays * DAY) } }, select: { userId: true, kind: true, toRoleIds: true } }),
    prisma.staffMember.findMany({ where: { guildId: guild.id }, select: { userId: true, loaUntil: true, since: true, probationUntil: true } }),
  ])
  const waiting = new Set(open.map((s) => s.userId))
  const info = new Map(loa.map((l) => [l.userId, l]))
  const lastMoves = await prisma.staffEvent.groupBy({ by: ['userId'], where: { guildId: guild.id, kind: { in: ['promote', 'demote'] } }, _max: { createdAt: true } })
  const lastMove = new Map(lastMoves.map((m) => [m.userId, m._max.createdAt]))

  for (const member of members) {
    if (waiting.has(member.id)) continue
    const me = info.get(member.id)
    const score = points.get(member.id) ?? 0
    const rank = rankRole(setup, member)
    const denied = (kind: string, ids: string[]) => recent.some((r) => r.userId === member.id && r.kind === kind && JSON.stringify(r.toRoleIds) === JSON.stringify(ids))

    if (promotions.mode !== 'off') {
      const earned = nextRoles(setup, rank).filter((r) => r.promoteAt != null && score >= r.promoteAt)
      const ids = earned.map((r) => r.roleId)
      if (earned.length && !denied('promote', ids)) {
        const automatic = promotions.mode === 'auto' && earned.length === 1 && !earned[0].approval
        await propose(guild, member, 'promote', rank?.roleId ?? null, ids, score, automatic)
        continue
      }
    }
    if (promotions.demotions !== 'off' && rank?.ladder && rank.keepAt != null && score < rank.keepAt) {
      const onLeave = me?.loaUntil && me.loaUntil > new Date()
      const since = lastMove.get(member.id) ?? me?.since ?? new Date()
      const settled = Date.now() - since.getTime() >= promotions.graceDays * DAY
      const probation = me?.probationUntil && me.probationUntil > new Date()
      const down = previousRole(setup, rank)
      const ids = down ? [down.roleId] : []
      if (!onLeave && settled && !probation && !denied('demote', ids)) {
        await propose(guild, member, 'demote', rank.roleId, ids, score, promotions.demotions === 'auto')
      }
    }
  }
}

async function propose(guild: Guild, member: GuildMember, kind: 'promote' | 'demote', fromRoleId: string | null, toRoleIds: string[], points: number, automatic: boolean) {
  if (automatic) {
    await moveRank(guild, member, kind, fromRoleId, toRoleIds[0] ?? null, null, points).catch((err) => console.warn(`Can't ${kind} a staff member of ${guild.name}:`, (err as Error).message))
    return
  }
  const { settings } = await staffSetup(guild.id)
  const s = await prisma.staffSuggestion.create({ data: { guildId: guild.id, userId: member.id, kind, fromRoleId, toRoleIds, points } })
  const channel = settings.promotions.channelId ? guild.channels.cache.get(settings.promotions.channelId) : undefined
  if (channel?.isTextBased()) {
    const posted = await channel.send(suggestionMessage(guild, { ...s, toRoleIds })).catch(() => null)
    if (posted) await prisma.staffSuggestion.update({ where: { id: s.id }, data: { channelId: channel.id, messageId: posted.id } })
  }
}

/** Points and counts of the current quota period, for everyone. */
export async function quotaCounts(guildId: string, period: 'week' | 'month') {
  const { start, end } = periodOf(period)
  const [points, counts] = await Promise.all([scores(guildId, start, end), countsByUser(guildId, start, end)])
  return { points, counts }
}
