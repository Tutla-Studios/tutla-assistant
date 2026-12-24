/** What staff management does by itself: leave, shifts, reviews, tasks, onboarding, quotas, awards and the digest. */
import { ButtonStyle, StringSelectMenuBuilder, type Guild, type GuildMember } from 'discord.js'
import { prisma } from '@/lib/database/prisma'
import { CommandError } from '@/bot/helpers/errors'
import { infoEmbed } from '@/bot/helpers/embeds'
import { button, NO_PINGS, row } from '@/bot/helpers/replies'
import { cacheDelete } from '@/lib/database/redis'
import { buildMessage, serverValues, userValues } from '@/systems/shared/messages'
import { json } from '@/systems/shared/input'
import { staffEvent } from './events'
import { progressOf, quotaCounts } from './ladder'
import { forgetStaffSetup, limitedKey, staffMembers, staffSetup } from './staff'
import { DAY, measuring, periodOf, scores, track } from './stats'
import { METRICS, QUOTA_METRICS } from './types'

const member = (guild: Guild, userId: string) => guild.members.fetch(userId).catch(() => null)

// ── leave of absence ────────────────────────────────────────────────────────

/** Go on leave. With `needsApproval`, it waits for someone who may approve promotions. */
export async function startLoa(guild: Guild, who: GuildMember, days: number, reason: string): Promise<string> {
  const { settings } = await staffSetup(guild.id)
  if (!settings.loa.enabled) throw new CommandError('Leave of absence is turned off in this server.')
  if (!Number.isInteger(days) || days < 1 || days > settings.loa.maxDays) throw new CommandError(`Leave can be from 1 to ${settings.loa.maxDays} days.`)
  const until = new Date(Date.now() + days * DAY)
  const pending = settings.loa.needsApproval
  await prisma.staffMember.upsert({
    where: { guildId_userId: { guildId: guild.id, userId: who.id } },
    update: { loaUntil: until, loaReason: reason || null, loaPending: pending },
    create: { guildId: guild.id, userId: who.id, loaUntil: until, loaReason: reason || null, loaPending: pending },
  })
  if (pending) {
    const channel = settings.promotions.channelId ? guild.channels.cache.get(settings.promotions.channelId) : undefined
    if (channel?.isTextBased()) {
      const embed = infoEmbed('Leave requested').setDescription(`${who} asks for **${days} days** of leave, until <t:${Math.floor(until.getTime() / 1000)}:D>.${reason ? `\nReason: ${reason}` : ''}`)
      await channel.send({ embeds: [embed], components: [row(button(`staff:loa:yes:${who.id}`, 'Approve', ButtonStyle.Success), button(`staff:loa:no:${who.id}`, 'Deny', ButtonStyle.Danger))], allowedMentions: NO_PINGS }).catch(() => null)
    }
    await staffEvent(guild, { userId: who.id, kind: 'loaRequest', data: { days, reason } })
    return `Your leave of ${days} days is waiting for approval.`
  }
  await loaRole(guild, who, true)
  await staffEvent(guild, { userId: who.id, kind: 'loa', data: { days, reason }, text: `${days} days${reason ? `: ${reason}` : ''}` })
  return `You are on leave until <t:${Math.floor(until.getTime() / 1000)}:D>. Your minimum and quota don't count until then.`
}

export async function answerLoa(guild: Guild, userId: string, approve: boolean, actor: GuildMember): Promise<string> {
  const row = await prisma.staffMember.findUnique({ where: { guildId_userId: { guildId: guild.id, userId } } })
  if (!row?.loaPending) return 'Somebody has already answered this.'
  await prisma.staffMember.update({ where: { guildId_userId: { guildId: guild.id, userId } }, data: approve ? { loaPending: false } : { loaPending: false, loaUntil: null, loaReason: null } })
  const who = await member(guild, userId)
  if (approve && who) await loaRole(guild, who, true)
  await who?.send(`Your leave in **${guild.name}** was ${approve ? 'approved' : 'denied'}.`).catch(() => null)
  if (approve) await staffEvent(guild, { userId, actorId: actor.id, kind: 'loa', text: row.loaReason ?? undefined })
  return approve ? 'Approved.' : 'Denied.'
}

export async function endLoa(guild: Guild, userId: string, actorId: string | null): Promise<boolean> {
  const { count } = await prisma.staffMember.updateMany({ where: { guildId: guild.id, userId, loaUntil: { not: null } }, data: { loaUntil: null, loaReason: null, loaPending: false } })
  const who = await member(guild, userId)
  if (who) await loaRole(guild, who, false)
  if (count) await staffEvent(guild, { userId, actorId, kind: 'loaEnd' })
  return count > 0
}

async function loaRole(guild: Guild, who: GuildMember, on: boolean) {
  const { settings } = await staffSetup(guild.id)
  const roleId = settings.loa.roleId
  if (!roleId || !guild.roles.cache.has(roleId)) return
  await (on ? who.roles.add(roleId, 'On leave') : who.roles.remove(roleId, 'Back from leave')).catch(() => null)
}

/** Leave that is over. */
async function endFinishedLeave(guild: Guild) {
  const done = await prisma.staffMember.findMany({ where: { guildId: guild.id, loaUntil: { lte: new Date() } }, select: { userId: true } })
  for (const { userId } of done) await endLoa(guild, userId, null)
}

// ── shifts ──────────────────────────────────────────────────────────────────

export async function clockIn(guild: Guild, who: GuildMember): Promise<string> {
  const { settings } = await staffSetup(guild.id)
  if (!settings.shifts.enabled) throw new CommandError('Shifts are turned off in this server.')
  if (await prisma.staffShift.findFirst({ where: { guildId: guild.id, userId: who.id, end: null } })) return 'You are already on duty.'
  await prisma.staffShift.create({ data: { guildId: guild.id, userId: who.id } })
  await prisma.staffMember.upsert({ where: { guildId_userId: { guildId: guild.id, userId: who.id } }, update: { lastActiveAt: new Date() }, create: { guildId: guild.id, userId: who.id, lastActiveAt: new Date() } })
  if (settings.shifts.roleId && guild.roles.cache.has(settings.shifts.roleId)) await who.roles.add(settings.shifts.roleId, 'On duty').catch(() => null)
  await staffEvent(guild, { userId: who.id, kind: 'clockIn' })
  return 'You are on duty.'
}

export async function clockOut(guild: Guild, userId: string, why = ''): Promise<string> {
  const shift = await prisma.staffShift.findFirst({ where: { guildId: guild.id, userId, end: null } })
  if (!shift) return "You aren't on duty."
  const end = new Date()
  await prisma.staffShift.update({ where: { id: shift.id }, data: { end } })
  const minutes = Math.floor((end.getTime() - shift.start.getTime()) / 60_000)
  if (minutes > 0) await track(guild, userId, 'duty', { count: minutes, trusted: true })
  const { settings } = await staffSetup(guild.id)
  const who = await member(guild, userId)
  if (who && settings.shifts.roleId) await who.roles.remove(settings.shifts.roleId, 'Off duty').catch(() => null)
  await staffEvent(guild, { userId, kind: 'clockOut', text: `${minutes} minutes${why ? ` (${why})` : ''}` })
  return `You are off duty, after ${minutes} minutes.`
}

export async function onDuty(guildId: string): Promise<string[]> {
  return (await prisma.staffShift.findMany({ where: { guildId, end: null }, select: { userId: true } })).map((s) => s.userId)
}

async function endIdleShifts(guild: Guild) {
  const { settings } = await staffSetup(guild.id)
  if (!settings.shifts.enabled || !settings.shifts.idleMinutes) return
  const open = await prisma.staffShift.findMany({ where: { guildId: guild.id, end: null } })
  const since = new Date(Date.now() - settings.shifts.idleMinutes * 60_000)
  for (const s of open) {
    const me = await prisma.staffMember.findUnique({ where: { guildId_userId: { guildId: guild.id, userId: s.userId } }, select: { lastActiveAt: true } })
    if ((me?.lastActiveAt ?? s.start) < since && s.start < since) await clockOut(guild, s.userId, 'idle')
  }
}

// ── reviews and tasks ───────────────────────────────────────────────────────

export async function review(guild: Guild, userId: string, reviewer: GuildMember, source: 'admin' | 'peer' | 'member', rating: number, comment: string): Promise<void> {
  const { settings } = await staffSetup(guild.id)
  if (!settings.reviews.enabled) throw new CommandError('Reviews are turned off in this server.')
  if (userId === reviewer.id) throw new CommandError("You can't review yourself.")
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw new CommandError('Give 1 to 5 stars.')
  const recent = await prisma.staffReview.findFirst({ where: { guildId: guild.id, userId, reviewerId: reviewer.id, createdAt: { gte: new Date(Date.now() - 7 * DAY) } } })
  if (recent && source !== 'member') throw new CommandError('You already reviewed them this week.')
  await prisma.staffReview.create({ data: { guildId: guild.id, userId, reviewerId: reviewer.id, source, rating, comment: comment.slice(0, 1000) } })
  await track(guild, userId, 'reviews', { points: rating * settings.points.reviewStar, trusted: true })
  await staffEvent(guild, { userId, actorId: source === 'member' ? null : reviewer.id, kind: 'review', data: { rating, source }, text: `${'★'.repeat(rating)}${'☆'.repeat(5 - rating)}${comment ? `: ${comment}` : ''}` })
}

export async function completeTask(guild: Guild, id: number, who: GuildMember, by: string | null): Promise<string> {
  const task = await prisma.staffTask.findFirst({ where: { id, guildId: guild.id } })
  if (!task) throw new CommandError('That task no longer exists.')
  if (task.userId ? task.userId !== who.id : task.roleId ? !who.roles.cache.has(task.roleId) : false) throw new CommandError("That task isn't for them.")
  const done = (task.doneBy as string[]) ?? []
  if (done.includes(who.id)) return 'That task is already done.'
  await prisma.staffTask.update({ where: { id }, data: { doneBy: json([...done, who.id]) } })
  await track(guild, who, 'tasks')
  await staffEvent(guild, { userId: who.id, actorId: by, kind: 'task', text: task.title })
  return `Done: **${task.title}**.`
}

// ── onboarding ──────────────────────────────────────────────────────────────

/** Someone got a staff role for the first time. */
export async function welcomeStaff(guild: Guild, who: GuildMember, roleId: string): Promise<void> {
  const { settings } = await staffSetup(guild.id)
  const existing = await prisma.staffMember.findUnique({ where: { guildId_userId: { guildId: guild.id, userId: who.id } } })
  if (existing?.onboardedAt || (existing && !settings.onboarding.enabled)) return
  const needs = settings.enabled && settings.onboarding.enabled && (settings.onboarding.checklist.length > 0 || settings.onboarding.quiz.length > 0)
  await prisma.staffMember.upsert({
    where: { guildId_userId: { guildId: guild.id, userId: who.id } },
    update: {},
    create: { guildId: guild.id, userId: who.id, onboardedAt: needs ? null : new Date(), probationUntil: needs || !settings.onboarding.probationDays ? null : new Date(Date.now() + settings.onboarding.probationDays * DAY) },
  })
  await cacheDelete(limitedKey(guild.id, who.id))
  if (existing) return
  await staffEvent(guild, { userId: who.id, kind: 'joined', text: `<@&${roleId}>` })
  if (!needs) return
  const values = { ...serverValues(guild), ...userValues(who.user, who), rank: guild.roles.cache.get(roleId)?.name ?? '' }
  const built = buildMessage(settings.onboarding.message, values)
  const list = settings.onboarding.checklist.map((c, i) => `${i + 1}. ${c}`).join('\n')
  const embeds = [...built.embeds, ...(list ? [infoEmbed('Checklist').setDescription(list.slice(0, 4000))] : [])]
  const next = settings.onboarding.quiz.length ? button(`staff:quiz:${guild.id}:0:0`, 'Start the quiz', ButtonStyle.Primary) : button(`staff:onboard:${guild.id}`, 'I have read all of it', ButtonStyle.Success)
  await who.send({ ...built, embeds, components: [row(next)] }).catch(() => null)
}

/** A question of the quiz, as a direct message. `right` counts the right answers so far. */
export async function quizStep(guild: Guild, step: number, right: number) {
  const { settings } = await staffSetup(guild.id)
  const q = settings.onboarding.quiz[step]
  if (!q) return null
  const menu = new StringSelectMenuBuilder()
    .setCustomId(`staff:answer:${guild.id}:${step}:${right}`)
    .setPlaceholder('Choose an answer')
    .addOptions(q.options.map((o, i) => ({ label: o.slice(0, 100), value: String(i) })))
  return { embeds: [infoEmbed(`Question ${step + 1} of ${settings.onboarding.quiz.length}`).setDescription(q.question)], components: [row(menu)] }
}

/** Finish onboarding: probation starts, and they may do everything their roles allow once it ends. */
export async function finishOnboarding(guild: Guild, userId: string): Promise<string> {
  const { settings } = await staffSetup(guild.id)
  const probation = settings.onboarding.probationDays
  await prisma.staffMember.upsert({
    where: { guildId_userId: { guildId: guild.id, userId } },
    update: { onboardedAt: new Date(), probationUntil: probation ? new Date(Date.now() + probation * DAY) : null },
    create: { guildId: guild.id, userId, onboardedAt: new Date(), probationUntil: probation ? new Date(Date.now() + probation * DAY) : null },
  })
  await cacheDelete(limitedKey(guild.id, userId))
  await staffEvent(guild, { userId, kind: 'onboarded' })
  return probation ? `You're all set! Your probation lasts ${probation} days.` : "You're all set! Welcome to the team."
}

// ── quotas, awards and the digest ───────────────────────────────────────────

const describe = (metric: string, n: number) => `${n} ${(QUOTA_METRICS[metric] ?? METRICS[metric] ?? metric).toLowerCase()}`

async function remindQuotas(guild: Guild) {
  const setup = await staffSetup(guild.id)
  const { quotas } = setup.settings
  if (!quotas.enabled || !quotas.remindDays) return
  const period = periodOf(quotas.period)
  const daysLeft = Math.ceil((period.end.getTime() - Date.now()) / DAY)
  if (daysLeft > quotas.remindDays) return
  const [members, counts, info] = await Promise.all([
    staffMembers(guild), quotaCounts(guild.id, quotas.period),
    prisma.staffMember.findMany({ where: { guildId: guild.id }, select: { userId: true, remindedFor: true, loaUntil: true } }),
  ])
  const byUser = new Map(info.map((i) => [i.userId, i]))
  for (const m of members) {
    const me = byUser.get(m.id)
    if (me?.remindedFor === period.key || (me?.loaUntil && me.loaUntil > new Date())) continue
    const points = counts.points.get(m.id) ?? 0
    const progress = progressOf(setup, m, 0, counts.counts.get(m.id) ?? {}, points)
    const missing = progress.quota.filter((q) => q.done < q.needed).map((q) => describe(q.metric, q.needed - q.done))
    if (!missing.length) continue
    const values = { ...serverValues(guild), ...userValues(m.user, m), daysLeft: String(daysLeft), period: quotas.period, missing: missing.join(', '), points: String(points) }
    await m.send(buildMessage(quotas.reminder, values)).catch(() => null)
    await prisma.staffMember.upsert({ where: { guildId_userId: { guildId: guild.id, userId: m.id } }, update: { remindedFor: period.key }, create: { guildId: guild.id, userId: m.id, remindedFor: period.key } })
  }
}

async function saveState(guild: Guild, change: Record<string, string>) {
  const { state } = await staffSetup(guild.id)
  const next = { ...state, ...change }
  await prisma.staffConfig.upsert({ where: { guildId: guild.id }, update: { state: json(next) }, create: { guildId: guild.id, state: json(next) } })
  await forgetStaffSetup(guild.id)
}

/** When a period is over, the one with the most points in it wins. */
async function giveAwards(guild: Guild) {
  const setup = await staffSetup(guild.id)
  const { awards } = setup.settings
  if (!awards.enabled) return
  const current = periodOf(awards.period)
  const last = periodOf(awards.period, new Date(current.start.getTime() - 1))
  if (setup.state.award === last.key) return
  // The first time, start counting from now instead of judging a period from before it was on.
  if (!setup.state.award) return saveState(guild, { award: last.key })
  const [points, members] = await Promise.all([scores(guild.id, last.start, last.end), staffMembers(guild)])
  const winner = members.map((m) => ({ m, p: points.get(m.id) ?? 0 })).filter((x) => x.p > 0).sort((a, b) => b.p - a.p)[0]
  await saveState(guild, { award: last.key })
  if (!winner) return
  if (awards.roleId && guild.roles.cache.get(awards.roleId)?.editable) {
    const role = guild.roles.cache.get(awards.roleId)!
    for (const holder of role.members.values()) if (holder.id !== winner.m.id) await holder.roles.remove(role, 'Award passed on').catch(() => null)
    await winner.m.roles.add(role, `Staff member of the ${awards.period}`).catch(() => null)
  }
  const channel = awards.channelId ? guild.channels.cache.get(awards.channelId) : undefined
  const values = { ...serverValues(guild), ...userValues(winner.m.user, winner.m), period: awards.period, points: String(winner.p) }
  if (channel?.isTextBased()) await channel.send(buildMessage(awards.message, values, { ping: [winner.m.id] })).catch(() => null)
  await staffEvent(guild, { userId: winner.m.id, kind: 'award', data: { period: last.key, points: winner.p }, text: `${awards.period}: ${winner.p} points` })
}

/** A summary of the past week, on Mondays. */
async function weeklyDigest(guild: Guild) {
  const setup = await staffSetup(guild.id)
  const { digest } = setup.settings
  if (!digest.enabled || !digest.channelId) return
  const week = periodOf('week')
  const last = periodOf('week', new Date(week.start.getTime() - 1))
  if (setup.state.digest === last.key) return
  const channel = guild.channels.cache.get(digest.channelId)
  await saveState(guild, { digest: last.key })
  if (!channel?.isTextBased()) return
  const [points, members, events] = await Promise.all([
    scores(guild.id, last.start, last.end),
    staffMembers(guild),
    prisma.staffEvent.groupBy({ by: ['kind'], where: { guildId: guild.id, createdAt: { gte: last.start, lt: last.end } }, _count: true }),
  ])
  const ranked = members.map((m) => ({ m, p: points.get(m.id) ?? 0 })).sort((a, b) => b.p - a.p)
  const top = ranked.slice(0, 10).map((x, i) => `**${i + 1}.** ${x.m} · ${x.p} points`).join('\n') || 'Nobody earned points.'
  const quiet = ranked.filter((x) => x.p === 0).map((x) => `${x.m}`).slice(0, 20).join(', ')
  const happened = events.map((e) => `${e.kind}: ${e._count}`).join(', ')
  const embed = infoEmbed(`Staff of the week of ${last.start.toISOString().slice(0, 10)}`).setDescription(top.slice(0, 4000))
  if (quiet) embed.addFields({ name: 'No points', value: quiet.slice(0, 1024) })
  if (happened) embed.addFields({ name: 'What happened', value: happened.slice(0, 1024) })
  await channel.send({ embeds: [embed], allowedMentions: NO_PINGS }).catch(() => null)
}

/** Everything the timers do, for one server. */
export async function hourly(guild: Guild): Promise<void> {
  if (!(await measuring(guild))) return
  await endFinishedLeave(guild)
  await remindQuotas(guild)
  await giveAwards(guild)
  await weeklyDigest(guild)
}

export async function often(guild: Guild): Promise<void> {
  if (!(await measuring(guild))) return
  await endIdleShifts(guild)
}

/** A minute in voice for each staff member who is talking with someone, and isn't deafened. */
export async function voiceMinute(guild: Guild): Promise<void> {
  if (guild.voiceStates.cache.size < 2 || !(await measuring(guild))) return
  for (const state of guild.voiceStates.cache.values()) {
    const channel = state.channel
    if (!state.member || state.member.user.bot || !channel || state.deaf || channel.members.filter((m) => !m.user.bot).size < 2) continue
    await track(guild, state.member, 'voice')
  }
}

