/** Cases: doing what a moderator, a rule or automod decided, keeping it, and taking it back. */
import { ButtonStyle, PermissionFlagsBits, type Guild, type GuildMember, type Message, type User } from 'discord.js'
import type { Prisma } from '@/generated/prisma/client'
import { prisma } from '@/lib/database/prisma'
import { serverHasPremium } from '@/lib/discord/servers'
import { CommandError } from '@/bot/helpers/errors'
import { field, infoEmbed } from '@/bot/helpers/embeds'
import { button, NO_PINGS, row } from '@/bot/helpers/replies'
import { buildMessage, serverValues, userValues } from '@/systems/shared/messages'
import { staffEvent } from '@/systems/staff/events'
import { rankRole } from '@/systems/staff/ladder'
import { managesServer, staffSetup } from '@/systems/staff/staff'
import { trackSafely } from '@/systems/staff/stats'
import { historyOf, lastMessage } from './history'
import { CASE_TYPES, spellDuration, withModDefaults, type CaseNote, type CaseType, type CaseView, type DmKind, type Evidence, type HistoryMessage, type ModSettings, type Punishment } from './types'

const MAX_TIMEOUT = 28 * 86_400

// ── settings, kept in memory ────────────────────────────────────────────────

export interface ModSetup {
  settings: ModSettings
}

const globalForMod = globalThis as unknown as { modSetups?: Map<string, Promise<ModSetup>> }
const setups = (globalForMod.modSetups ??= new Map())

export function modSetup(guildId: string): Promise<ModSetup> {
  let setup = setups.get(guildId)
  if (!setup) {
    setup = prisma.modConfig.findUnique({ where: { guildId } }).then((c) => ({ settings: withModDefaults(c?.settings) }))
    setups.set(guildId, setup)
    setup.catch(() => setups.delete(guildId))
  }
  return setup
}

export const forgetModSetup = (guildId: string) => void setups.delete(guildId)

/**
 * Whether a server has the cases feature: looking cases up, changing them, proof, notes, saved messages
 * and appeals. Punishing is free everywhere, and cases are kept for every server, so the punishment
 * rules can count warnings and the history is there when premium is turned on.
 */
export const hasCases = async (guild: Guild) => (await serverHasPremium(guild)).active

/** For the commands and dashboard pages of cases. */
export async function needCases(guild: Guild): Promise<void> {
  if (!(await hasCases(guild))) throw new CommandError('🔮 Cases need Tutla Premium for this server. An admin with premium can turn it on in the dashboard, under Settings. Punishing works without it.')
}

// ── cases ───────────────────────────────────────────────────────────────────

type CaseRow = Awaited<ReturnType<typeof prisma.modCase.findFirstOrThrow>>

export function caseView(c: CaseRow): CaseView {
  return {
    id: c.id, number: c.number, type: c.type as CaseType, userId: c.userId, userName: c.userName, moderatorId: c.moderatorId, moderatorName: c.moderatorName,
    reason: c.reason, evidence: (c.evidence as Evidence) ?? {}, duration: c.duration, expiresAt: c.expiresAt?.toISOString() ?? null, status: c.status as CaseView['status'],
    auto: c.auto, pardonedBy: c.pardonedBy, pardonReason: c.pardonReason, appealStatus: c.appealStatus, appeal: c.appeal,
    proof: c.proof, notes: Array.isArray(c.notes) ? (c.notes as unknown as CaseNote[]) : [], history: Array.isArray(c.history) ? (c.history as unknown as HistoryMessage[]) : [],
    createdAt: c.createdAt.toISOString(),
  }
}

/** The next case number of a server. */
async function nextNumber(guildId: string): Promise<number> {
  const config = await prisma.modConfig.upsert({ where: { guildId }, update: { nextCase: { increment: 1 } }, create: { guildId, nextCase: 2 }, select: { nextCase: true } })
  return config.nextCase - 1
}

const COLORS: Record<CaseType, number> = { warn: 0xd9a441, mute: 0xd9a441, unmute: 0x4caf7d, kick: 0xd95757, softban: 0xd95757, tempban: 0xd95757, ban: 0xb03a3a, unban: 0x4caf7d, note: 0x5b8def }

/** How a case looks in Discord. Without the cases feature it has no number. */
export function caseEmbed(c: CaseView, numbered = true) {
  const embed = infoEmbed(numbered ? `Case ${c.number} · ${CASE_TYPES[c.type]}` : CASE_TYPES[c.type])
    .setColor(COLORS[c.type])
    .addFields(field('Member', `<@${c.userId}> (${c.userName})`), field('Moderator', c.moderatorId ? `<@${c.moderatorId}>` : c.moderatorName))
  if (c.duration) embed.addFields(field('Length', spellDuration(c.duration)))
  if (c.expiresAt) embed.addFields(field('Ends', `<t:${Math.floor(Date.parse(c.expiresAt) / 1000)}:R>`))
  embed.addFields(field('Reason', c.reason || 'None given', false))
  if (c.evidence.content || c.evidence.messageUrl) embed.addFields(field('Evidence', [c.evidence.content && `> ${c.evidence.content.slice(0, 900).replace(/\n/g, '\n> ')}`, c.evidence.messageUrl].filter(Boolean).join('\n'), false))
  if (c.evidence.attachments?.length) embed.addFields(field('Files', c.evidence.attachments.slice(0, 5).join('\n'), false))
  if (c.proof) embed.addFields(field('Proof', c.proof.slice(0, 1024), false))
  if (c.notes.length) embed.addFields(field(`Notes (${c.notes.length})`, c.notes.slice(-3).map((n) => `**${n.byName}:** ${n.text}`).join('\n').slice(0, 1024), false))
  if (c.status !== 'active') embed.addFields(field('Status', c.status === 'pardoned' ? `Pardoned${c.pardonedBy ? ` by <@${c.pardonedBy}>` : ''}${c.pardonReason ? `: ${c.pardonReason}` : ''}` : c.status))
  if (c.auto) embed.setFooter({ text: c.auto === 'rule' ? 'By a punishment rule' : c.auto === 'manual' ? 'Done in Discord' : c.auto === 'discord' ? "By Discord's AutoMod" : c.auto === 'joinguard' ? 'By the join guard' : `By automod: ${c.auto.replace('automod:', '')}` })
  return embed.setTimestamp(new Date(c.createdAt))
}

async function postLog(guild: Guild, settings: ModSettings, c: CaseView) {
  const channel = settings.logChannelId ? guild.channels.cache.get(settings.logChannelId) : undefined
  if (!channel?.isTextBased()) return
  const posted = await channel.send({ embeds: [caseEmbed(c, await hasCases(guild))], allowedMentions: NO_PINGS }).catch(() => null)
  if (posted) await prisma.modCase.update({ where: { id: c.id }, data: { logChannelId: channel.id, logMessageId: posted.id } })
}

/** Show a change to a case in its log message. */
async function updateLog(guild: Guild, row: CaseRow) {
  if (!row.logChannelId || !row.logMessageId) return
  const channel = guild.channels.cache.get(row.logChannelId)
  if (!channel?.isTextBased()) return
  await channel.messages.edit(row.logMessageId, { embeds: [caseEmbed(caseView(row))] }).catch(() => null)
}

export async function activeWarnings(guildId: string, userId: string, withinDays = 0): Promise<number> {
  return prisma.modCase.count({
    where: { guildId, userId, type: 'warn', status: 'active', ...(withinDays ? { createdAt: { gte: new Date(Date.now() - withinDays * 86_400_000) } } : {}) },
  })
}

async function appealButton(guild: Guild, settings: ModSettings, c: CaseView) {
  return settings.appeals.enabled && settings.appeals.channelId && settings.appeals.types.includes(c.type) && (await hasCases(guild))
    ? [row(button(`mod:appeal:${guild.id}:${c.id}`, 'Appeal', ButtonStyle.Secondary))]
    : []
}

/** Tell the member, before they are kicked or banned and can't be reached. */
async function tell(guild: Guild, settings: ModSettings, user: User, member: GuildMember | null, c: CaseView) {
  const kind = c.type as DmKind
  if (c.type === 'note' || !settings.dm[kind]) return
  const components = await appealButton(guild, settings, c)
  const values = {
    ...serverValues(guild), ...userValues(user, member),
    'case.number': String(c.number), 'case.type': CASE_TYPES[c.type], 'case.reason': c.reason, 'case.duration': spellDuration(c.duration) ? `Length: ${spellDuration(c.duration)}` : '',
    'case.expires': c.expiresAt ? `<t:${Math.floor(Date.parse(c.expiresAt) / 1000)}:R>` : '', 'case.warnings': String(await activeWarnings(guild.id, user.id, settings.warnExpiryDays)),
    moderator: settings.privacy.showModerator ? c.moderatorName : 'the staff',
    appeal: components.length ? 'Press the button below to appeal.' : '',
  }
  const embeds = settings.privacy.showEvidence && (c.evidence.content || c.proof) ? [infoEmbed('What it is about').setDescription([c.evidence.content && `> ${c.evidence.content.slice(0, 1500).replace(/\n/g, '\n> ')}`, c.proof].filter(Boolean).join('\n'))] : []
  const message = buildMessage(settings.messages[kind], values)
  await user.send({ ...message, embeds: [...(message.embeds ?? []), ...embeds].slice(0, 10), components }).catch(() => null)
}

export interface Action {
  type: CaseType
  user: User
  /** Who did it. Null for the bot itself. */
  moderator: GuildMember | null
  reason?: string
  evidence?: Evidence
  /** Seconds, for mutes and temporary bans. */
  duration?: number | null
  auto?: string | null
  /** Skip asking for a second staff member, for when one already approved. */
  approved?: boolean
  /** The message it is about, deleted afterwards when the server wants that. */
  proofMessage?: Message | null
}

const isPunishment = (t: CaseType): t is Punishment => ['warn', 'mute', 'kick', 'softban', 'tempban', 'ban'].includes(t)
/** Immune roles count for the kind they are set for: a softban is a kick, a temporary ban a ban. */
const IMMUNE_AS: Partial<Record<CaseType, Punishment[]>> = { warn: ['warn'], mute: ['mute'], kick: ['kick'], softban: ['softban', 'kick'], tempban: ['tempban', 'ban'], ban: ['ban'] }

/** Why the moderator can't do this to them, or null. */
async function refusal(guild: Guild, settings: ModSettings, a: Action, member: GuildMember | null): Promise<string | null> {
  if (a.user.id === guild.client.user.id) return "I can't do that to myself."
  if (a.moderator && a.user.id === a.moderator.id && a.type !== 'note') return "You can't do that to yourself."
  if (a.user.id === guild.ownerId && a.type !== 'note' && a.type !== 'unban') return "Nobody can do that to the owner of the server."
  if (!member) return null
  if (a.type !== 'note' && a.type !== 'unmute' && member.roles.cache.hasAny(...settings.protectedRoleIds)) return `${member.displayName} has a protected role.`
  const immune = (IMMUNE_AS[a.type] ?? []).flatMap((t) => settings.perType[t].immune)
  if (immune.length && member.roles.cache.hasAny(...immune)) return `${member.displayName} has a role that can't get a ${CASE_TYPES[a.type].toLowerCase()}.`
  const mod = a.moderator
  if (mod && mod.id !== guild.ownerId && a.type !== 'note') {
    if (settings.useHierarchy && mod.roles.highest.comparePositionTo(member.roles.highest) <= 0) return `Your highest role has to be above that of ${member.displayName}.`
    const setup = await staffSetup(guild.id)
    const theirs = rankRole(setup, member)
    const mine = rankRole(setup, mod)
    if (theirs && !managesServer(mod) && (mine?.rank ?? -1) <= theirs.rank) return `${member.displayName} is staff of the same rank as you, or higher.`
  }
  const me = guild.members.me
  if (['kick', 'softban'].includes(a.type) && !member.kickable) return `I can't kick ${member.displayName}. Put my role above theirs.`
  if (['ban', 'tempban'].includes(a.type) && !member.bannable) return `I can't ban ${member.displayName}. Put my role above theirs.`
  if (a.type === 'mute' && !settings.muteRoleId && (!member.moderatable || !me?.permissions.has(PermissionFlagsBits.ModerateMembers))) return `I can't time out ${member.displayName}. Put my role above theirs.`
  return null
}

/** Too many bans or kicks by one staff member in the last hour. */
async function overLimit(guild: Guild, moderator: GuildMember, type: CaseType): Promise<boolean> {
  if (!['ban', 'tempban', 'softban', 'kick'].includes(type) || managesServer(moderator)) return false
  const { settings } = await staffSetup(guild.id)
  if (!settings.safety.banLimit) return false
  const done = await prisma.modCase.count({ where: { guildId: guild.id, moderatorId: moderator.id, type: { in: ['ban', 'tempban', 'softban', 'kick'] }, createdAt: { gte: new Date(Date.now() - 3_600_000) } } })
  if (done < settings.safety.banLimit) return false
  const channel = settings.safety.alertChannelId ? guild.channels.cache.get(settings.safety.alertChannelId) : undefined
  if (channel?.isTextBased()) {
    await channel.send({ content: `⚠️ ${moderator} tried to do more than ${settings.safety.banLimit} bans and kicks in an hour. It was stopped.`, allowedMentions: NO_PINGS }).catch(() => null)
  }
  await staffEvent(guild, { userId: moderator.id, kind: 'banLimit', text: `${done} in the last hour` })
  return true
}

/** Do it in Discord. */
async function carryOut(guild: Guild, settings: ModSettings, a: Action, member: GuildMember | null, reason: string) {
  const audit = `${a.moderator ? `${a.moderator.user.username}: ` : ''}${reason || 'No reason given'}`.slice(0, 500)
  const seconds = a.duration ?? 0
  switch (a.type) {
    case 'mute':
      if (!member) throw new CommandError('They are not in this server.')
      if (settings.muteRoleId) await member.roles.add(settings.muteRoleId, audit)
      else await member.timeout(Math.min(seconds || defaultMinutes(settings, 'mute') * 60, MAX_TIMEOUT) * 1000, audit)
      return
    case 'unmute':
      if (!member) throw new CommandError('They are not in this server.')
      if (settings.muteRoleId) await member.roles.remove(settings.muteRoleId, audit).catch(() => null)
      await member.timeout(null, audit).catch(() => null)
      return
    case 'kick':
      if (!member) throw new CommandError('They are not in this server.')
      await member.kick(audit)
      return
    case 'softban':
      await guild.bans.create(a.user.id, { reason: audit, deleteMessageSeconds: Math.max(1, settings.deleteDays) * 86_400 })
      await guild.bans.remove(a.user.id, 'Softban').catch(() => null)
      return
    case 'ban':
    case 'tempban':
      await guild.bans.create(a.user.id, { reason: audit, deleteMessageSeconds: settings.deleteDays * 86_400 })
      return
    case 'unban':
      await guild.bans.remove(a.user.id, audit)
      return
  }
}

/** How long a mute or temporary ban lasts when the moderator gives no length. */
export const defaultMinutes = (settings: ModSettings, type: 'mute' | 'tempban') => settings.perType[type].minutes || (type === 'mute' ? settings.defaultMuteMinutes : 0)

/** A reason by short name: "spam" becomes "Spamming". Anything else stays as it is. */
export function expandReason(settings: ModSettings, reason: string): string {
  const [first, ...rest] = reason.trim().split(/\s+/)
  const found = first && settings.reasons.find((r) => r.name.toLowerCase() === first.toLowerCase())
  return found ? [found.text, ...rest].join(' ') : reason.trim()
}

/**
 * Warn, mute, kick or ban someone, or make a note: checks that it may be done, does it, keeps the case,
 * tells them, logs it, counts it for the moderator, and applies the punishment rules after a warning.
 */
export async function punish(guild: Guild, a: Action): Promise<CaseView> {
  const { settings } = await modSetup(guild.id)
  const member = await guild.members.fetch(a.user.id).catch(() => null)
  const given = expandReason(settings, a.reason ?? '').slice(0, 1000)
  const per = isPunishment(a.type) ? settings.perType[a.type] : null
  if (!given && a.moderator && a.type !== 'unban' && a.type !== 'unmute' && a.type !== 'note' && (settings.requireReason || per?.forceReason)) throw new CommandError('Give a reason.')
  const reason = given || per?.reason || ''
  const problem = await refusal(guild, settings, a, member)
  if (problem) throw new CommandError(problem)
  if (['mute', 'kick'].includes(a.type) && !member) throw new CommandError(`${a.user.username} is not in this server.`)
  if (a.type === 'unban' && !(await guild.bans.fetch(a.user.id).catch(() => null))) throw new CommandError(`${a.user.username} isn't banned.`)
  if (a.moderator && (await overLimit(guild, a.moderator, a.type))) throw new CommandError('You did too many bans and kicks in the last hour. The admins were told.')

  const duration = a.type === 'mute' ? a.duration || defaultMinutes(settings, 'mute') * 60 : a.type === 'tempban' ? a.duration || (settings.perType.tempban.minutes * 60 || null) : null
  if (a.type === 'tempban' && !duration) throw new CommandError('A temporary ban needs a length, like 7d.')
  if (a.type === 'mute' && !settings.muteRoleId && duration! > MAX_TIMEOUT) throw new CommandError('A timeout can be at most 28 days. Choose a mute role in the moderation settings for longer mutes.')

  const { settings: staff } = await staffSetup(guild.id)
  const pending = a.type === 'ban' && staff.safety.twoPersonBans && !!a.moderator && !a.approved && !managesServer(a.moderator)

  // Their last message is the proof when nothing else is.
  // Saved messages are part of the cases feature.
  const premium = await hasCases(guild)
  let evidence = a.evidence ?? {}
  if (premium && !evidence.content && !evidence.messageUrl && settings.history.keep && a.type !== 'unban' && a.type !== 'unmute') {
    const last = lastMessage(guild.id, a.user.id)
    if (last) evidence = { content: last.content, messageUrl: last.url, verified: true }
  }
  const history = premium && settings.history.keep ? historyOf(guild.id, a.user.id, settings.history.deleted) : []

  const number = await nextNumber(guild.id)
  const row = await prisma.modCase.create({
    data: {
      guildId: guild.id, number, type: a.type, userId: a.user.id, userName: a.user.username,
      moderatorId: a.moderator?.id ?? null, moderatorName: a.moderator?.displayName ?? 'Tutla Assistant',
      reason, evidence: evidence as Prisma.InputJsonValue, history: history as unknown as Prisma.InputJsonValue, duration,
      expiresAt: duration ? new Date(Date.now() + duration * 1000) : null,
      status: pending ? 'pending' : a.type === 'unban' || a.type === 'unmute' ? 'expired' : 'active', auto: a.auto ?? null,
    },
  })
  const view = caseView(row)
  if (pending) {
    await askSecondStaff(guild, view)
    return view
  }

  // Before they leave the server, or they couldn't be told.
  if (['kick', 'softban', 'ban', 'tempban'].includes(a.type)) await tell(guild, settings, a.user, member, view)
  try {
    await carryOut(guild, settings, a, member, reason)
  } catch (err) {
    await prisma.modCase.delete({ where: { id: row.id } })
    if (err instanceof CommandError) throw err
    throw new CommandError(`Discord didn't let me: ${(err as Error).message.slice(0, 200)}`)
  }
  if (!['kick', 'softban', 'ban', 'tempban'].includes(a.type)) await tell(guild, settings, a.user, member, view)
  // Ending a mute or ban ends its case.
  if (a.type === 'unmute') await prisma.modCase.updateMany({ where: { guildId: guild.id, userId: a.user.id, type: 'mute', status: 'active' }, data: { status: 'expired' } })
  if (a.type === 'unban') await prisma.modCase.updateMany({ where: { guildId: guild.id, userId: a.user.id, type: { in: ['ban', 'tempban'] }, status: 'active' }, data: { status: 'expired' } })

  if (settings.deleteProof && a.proofMessage?.deletable) await a.proofMessage.delete().catch(() => null)
  await postLog(guild, settings, view)
  if (a.moderator) trackSafely(guild, a.moderator, `case:${a.type}`)
  if (a.type === 'warn') await applyRules(guild, settings, a.user).catch((err) => console.error('Punishment rules failed:', err))
  return view
}

/** After a warning: the strongest rule whose number of warnings was just reached. */
async function applyRules(guild: Guild, settings: ModSettings, user: User) {
  const reached: typeof settings.rules = []
  for (const rule of settings.rules) {
    const n = await activeWarnings(guild.id, user.id, rule.withinDays || 0)
    if (n === rule.warnings) reached.push(rule)
  }
  const order = ['mute', 'kick', 'softban', 'tempban', 'ban']
  const rule = reached.sort((a, b) => order.indexOf(b.action) - order.indexOf(a.action))[0]
  if (!rule) return
  await punish(guild, {
    type: rule.action, user, moderator: null, auto: 'rule',
    reason: `${rule.warnings} warnings${rule.withinDays ? ` in ${rule.withinDays} days` : ''}`,
    duration: rule.action === 'mute' || rule.action === 'tempban' ? rule.duration * 60 : null,
  }).catch((err) => console.warn(`A punishment rule of ${guild.name} failed:`, (err as Error).message))
}

// ── two-person bans ─────────────────────────────────────────────────────────

async function askSecondStaff(guild: Guild, c: CaseView) {
  const { settings: staff } = await staffSetup(guild.id)
  const { settings } = await modSetup(guild.id)
  const channel = guild.channels.cache.get(staff.safety.alertChannelId ?? settings.logChannelId ?? '')
  if (!channel?.isTextBased()) throw new CommandError('A ban here needs a second staff member, but there is no channel to ask in. Choose one in the staff safety settings.')
  await channel.send({
    content: 'This ban needs a second staff member who may ban.',
    embeds: [caseEmbed(c)],
    components: [row(button(`mod:ban:${c.id}:yes`, 'Approve the ban', ButtonStyle.Danger), button(`mod:ban:${c.id}:no`, 'Deny'))],
    allowedMentions: NO_PINGS,
  })
}

export async function answerBan(guild: Guild, caseId: number, approve: boolean, actor: GuildMember): Promise<string> {
  const c = await prisma.modCase.findFirst({ where: { id: caseId, guildId: guild.id } })
  if (!c || c.status !== 'pending') return 'Somebody has already answered this.'
  if (c.moderatorId === actor.id) return "You can't approve your own ban."
  const { count } = await prisma.modCase.updateMany({ where: { id: caseId, status: 'pending' }, data: { status: approve ? 'active' : 'denied' } })
  if (!count) return 'Somebody has already answered this.'
  if (!approve) return 'The ban was denied.'
  const user = await guild.client.users.fetch(c.userId)
  const { settings } = await modSetup(guild.id)
  const member = await guild.members.fetch(c.userId).catch(() => null)
  const view = caseView({ ...c, status: 'active' })
  await tell(guild, settings, user, member, view)
  await carryOut(guild, settings, { type: 'ban', user, moderator: actor, reason: c.reason }, member, `${c.reason} (approved by ${actor.user.username})`)
  await postLog(guild, settings, view)
  if (c.moderatorId) trackSafely(guild, c.moderatorId, 'case:ban')
  return 'They were banned.'
}

// ── changing cases ──────────────────────────────────────────────────────────

export async function findCase(guildId: string, number: number): Promise<CaseRow> {
  const c = Number.isInteger(number) ? await prisma.modCase.findUnique({ where: { guildId_number: { guildId, number } } }) : null
  if (!c) throw new CommandError(`There is no case ${number}.`)
  return c
}

/** Take a case back. A mute or ban that is still on ends. */
export async function pardon(guild: Guild, number: number, actor: GuildMember | null, reason: string): Promise<CaseView> {
  const c = await findCase(guild.id, number)
  if (c.status === 'pardoned') throw new CommandError(`Case ${number} was already pardoned.`)
  const { settings } = await modSetup(guild.id)
  const row = await prisma.modCase.update({ where: { id: c.id }, data: { status: 'pardoned', pardonedBy: actor?.id ?? null, pardonReason: reason.slice(0, 500) || null, pardonedAt: new Date() } })
  if (c.status === 'active') {
    const member = await guild.members.fetch(c.userId).catch(() => null)
    if (c.type === 'mute' && member) {
      if (settings.muteRoleId) await member.roles.remove(settings.muteRoleId, `Case ${number} pardoned`).catch(() => null)
      await member.timeout(null, `Case ${number} pardoned`).catch(() => null)
    }
    if (c.type === 'ban' || c.type === 'tempban') await guild.bans.remove(c.userId, `Case ${number} pardoned`).catch(() => null)
  }
  // Their own case taken back counts against the moderator.
  if (c.moderatorId && c.moderatorId !== actor?.id) trackSafely(guild, c.moderatorId, 'pardoned', { trusted: true })
  await updateLog(guild, row)
  return caseView(row)
}

/** Change how long a mute or temporary ban lasts, from when it began. */
export async function changeDuration(guild: Guild, number: number, seconds: number): Promise<CaseView> {
  const c = await findCase(guild.id, number)
  if (!['mute', 'tempban', 'ban'].includes(c.type) || c.status !== 'active') throw new CommandError('Only a mute or ban that is still on can get another length.')
  const { settings } = await modSetup(guild.id)
  const expiresAt = new Date(c.createdAt.getTime() + seconds * 1000)
  if (expiresAt <= new Date()) throw new CommandError('That length is already over. Pardon the case instead.')
  if (c.type === 'mute' && !settings.muteRoleId) {
    if (expiresAt.getTime() - Date.now() > MAX_TIMEOUT * 1000) throw new CommandError('A timeout can be at most 28 days from now.')
    const member = await guild.members.fetch(c.userId).catch(() => null)
    await member?.timeout(expiresAt.getTime() - Date.now(), `Case ${number} changed`)
  }
  const row = await prisma.modCase.update({ where: { id: c.id }, data: { duration: seconds, expiresAt, type: c.type === 'ban' ? 'tempban' : c.type } })
  await updateLog(guild, row)
  return caseView(row)
}

/** Add proof to a case: a link, or what a screenshot shows. */
export async function setProof(guild: Guild, number: number, proof: string): Promise<CaseView> {
  const c = await findCase(guild.id, number)
  const row = await prisma.modCase.update({ where: { id: c.id }, data: { proof: proof.trim().slice(0, 1000) } })
  await updateLog(guild, row)
  return caseView(row)
}

/** A note of staff about a case. */
export async function addCaseNote(guild: Guild, number: number, by: { id: string | null; name: string }, text: string): Promise<CaseView> {
  const c = await findCase(guild.id, number)
  const note = text.trim().slice(0, 500)
  if (!note) throw new CommandError('Write the note.')
  const notes = [...(Array.isArray(c.notes) ? (c.notes as unknown as CaseNote[]) : []), { byId: by.id, byName: by.name, text: note, at: new Date().toISOString() }].slice(-50)
  const row = await prisma.modCase.update({ where: { id: c.id }, data: { notes: notes as unknown as Prisma.InputJsonValue } })
  await updateLog(guild, row)
  return caseView(row)
}

/** Close all active warnings of a member, like unwarn without a case number. */
export async function clearWarnings(guild: Guild, userId: string, actor: GuildMember | null, reason: string): Promise<number> {
  const { count } = await prisma.modCase.updateMany({ where: { guildId: guild.id, userId, type: 'warn', status: 'active' }, data: { status: 'pardoned', pardonedBy: actor?.id ?? null, pardonReason: reason.slice(0, 500) || 'All warnings cleared', pardonedAt: new Date() } })
  return count
}

export async function editReason(guild: Guild, number: number, reason: string): Promise<CaseView> {
  const c = await findCase(guild.id, number)
  const { settings } = await modSetup(guild.id)
  const row = await prisma.modCase.update({ where: { id: c.id }, data: { reason: expandReason(settings, reason).slice(0, 1000) } })
  await updateLog(guild, row)
  return caseView(row)
}

/** Delete a case for good. Only for people who manage the server. */
export async function deleteCase(guild: Guild, number: number): Promise<void> {
  const c = await findCase(guild.id, number)
  await prisma.modCase.delete({ where: { id: c.id } })
  if (c.logChannelId && c.logMessageId) {
    const channel = guild.channels.cache.get(c.logChannelId)
    if (channel?.isTextBased()) await channel.messages.delete(c.logMessageId).catch(() => null)
  }
}

// ── what runs by itself ─────────────────────────────────────────────────────

/** End mutes and temporary bans whose time is up, and warnings that are too old to count. */
export async function expireCases(guild: Guild): Promise<void> {
  const due = await prisma.modCase.findMany({ where: { guildId: guild.id, status: 'active', expiresAt: { lte: new Date() } }, take: 50 })
  const { settings } = await modSetup(guild.id)
  for (const c of due) {
    await prisma.modCase.update({ where: { id: c.id }, data: { status: 'expired' } })
    if (c.type === 'tempban') {
      await guild.bans.remove(c.userId, `Case ${c.number} ended`).catch(() => null)
      const user = await guild.client.users.fetch(c.userId).catch(() => null)
      if (user && settings.dm.unban) await user.send(buildMessage(settings.messages.unban, { ...serverValues(guild), ...userValues(user) })).catch(() => null)
    }
    if (c.type === 'mute' && settings.muteRoleId) {
      const member = await guild.members.fetch(c.userId).catch(() => null)
      await member?.roles.remove(settings.muteRoleId, `Case ${c.number} ended`).catch(() => null)
    }
    if (settings.logExpired && (c.type === 'mute' || c.type === 'tempban')) {
      const channel = settings.logChannelId ? guild.channels.cache.get(settings.logChannelId) : undefined
      const numbered = await hasCases(guild)
      if (channel?.isTextBased()) await channel.send({ content: `⏱️ The ${c.type === 'mute' ? 'mute' : 'ban'} of <@${c.userId}> (${c.userName})${numbered ? ` from case ${c.number}` : ''} ended.`, allowedMentions: NO_PINGS }).catch(() => null)
    }
  }
  if (settings.warnExpiryDays) {
    await prisma.modCase.updateMany({ where: { guildId: guild.id, type: 'warn', status: 'active', createdAt: { lt: new Date(Date.now() - settings.warnExpiryDays * 86_400_000) } }, data: { status: 'expired' } })
  }
}

// ── appeals ─────────────────────────────────────────────────────────────────

export async function submitAppeal(guild: Guild, caseId: number, user: User, text: string): Promise<string> {
  const c = await prisma.modCase.findFirst({ where: { id: caseId, guildId: guild.id } })
  if (!c || c.userId !== user.id) return 'That case is gone.'
  if (!(await hasCases(guild))) return 'Appeals are closed in that server.'
  const { settings } = await modSetup(guild.id)
  if (!settings.appeals.enabled || !settings.appeals.types.includes(c.type as CaseType)) return 'Appeals are closed in that server.'
  if (c.status === 'pardoned' || c.status === 'expired') return 'That case is already over.'
  if (c.appealStatus === 'open') return 'Your appeal is waiting for an answer.'
  if (c.appealedAt && Date.now() - c.appealedAt.getTime() < settings.appeals.cooldownHours * 3_600_000) return `You can appeal again <t:${Math.floor((c.appealedAt.getTime() + settings.appeals.cooldownHours * 3_600_000) / 1000)}:R>.`
  const channel = settings.appeals.channelId ? guild.channels.cache.get(settings.appeals.channelId) : undefined
  if (!channel?.isTextBased()) return 'Appeals are closed in that server.'
  await prisma.modCase.update({ where: { id: c.id }, data: { appealStatus: 'open', appeal: text.slice(0, 2000), appealedAt: new Date() } })
  const embed = caseEmbed(caseView(c)).setTitle(`Appeal for case ${c.number}`).addFields(field(settings.appeals.question.slice(0, 256), text.slice(0, 1024), false))
  await channel.send({ embeds: [embed], components: [row(button(`mod:appealed:${c.id}:yes`, 'Accept and pardon', ButtonStyle.Success), button(`mod:appealed:${c.id}:no`, 'Deny', ButtonStyle.Danger))], allowedMentions: NO_PINGS })
  return 'Your appeal was sent. You get a message when it is answered.'
}

export async function answerAppeal(guild: Guild, caseId: number, accept: boolean, actor: GuildMember): Promise<string> {
  const c = await prisma.modCase.findFirst({ where: { id: caseId, guildId: guild.id } })
  if (!c || c.appealStatus !== 'open') return 'Somebody has already answered this.'
  await prisma.modCase.update({ where: { id: c.id }, data: { appealStatus: accept ? 'accepted' : 'denied' } })
  if (accept) await pardon(guild, c.number, actor, 'Appeal accepted').catch(() => null)
  const { settings } = await modSetup(guild.id)
  const user = await guild.client.users.fetch(c.userId).catch(() => null)
  if (user) {
    const values = { ...serverValues(guild), ...userValues(user), 'case.number': String(c.number), 'case.type': CASE_TYPES[c.type as CaseType], 'case.reason': c.reason, moderator: actor.displayName }
    await user.send(buildMessage(accept ? settings.appeals.accepted : settings.appeals.denied, values)).catch(() => null)
  }
  return accept ? 'Accepted, and the case was pardoned.' : 'Denied.'
}

// ── searching ───────────────────────────────────────────────────────────────

export const PAGE = 25

export async function searchCases(guildId: string, q: { user?: string; moderator?: string; type?: string; status?: string; from?: string; to?: string; text?: string; page?: number; onlyBy?: string | null }) {
  const where: Prisma.ModCaseWhereInput = { guildId }
  const id = (s?: string) => s?.match(/\d{15,21}/)?.[0]
  if (q.user) where.OR = id(q.user) ? [{ userId: id(q.user) }] : [{ userName: { contains: q.user, mode: 'insensitive' } }]
  if (q.moderator) where.AND = [id(q.moderator) ? { moderatorId: id(q.moderator) } : { moderatorName: { contains: q.moderator, mode: 'insensitive' } }]
  if (q.onlyBy) where.moderatorId = q.onlyBy
  if (q.type && Object.hasOwn(CASE_TYPES, q.type)) where.type = q.type
  if (q.status) where.status = q.status
  if (q.text) where.reason = { contains: q.text, mode: 'insensitive' }
  const from = q.from ? new Date(q.from) : null
  const to = q.to ? new Date(q.to) : null
  if ((from && !Number.isNaN(from.getTime())) || (to && !Number.isNaN(to.getTime()))) where.createdAt = { ...(from && !Number.isNaN(from.getTime()) ? { gte: from } : {}), ...(to && !Number.isNaN(to.getTime()) ? { lte: to } : {}) }
  const page = Math.max(0, Math.floor(q.page ?? 0))
  const [rows, total] = await Promise.all([
    prisma.modCase.findMany({ where, orderBy: { number: 'desc' }, skip: page * PAGE, take: PAGE }),
    prisma.modCase.count({ where }),
  ])
  return { cases: rows.map(caseView), total }
}

export async function casesCsv(guildId: string, onlyBy: string | null): Promise<string> {
  const rows = await prisma.modCase.findMany({ where: { guildId, ...(onlyBy ? { moderatorId: onlyBy } : {}) }, orderBy: { number: 'asc' }, take: 50_000 })
  const cell = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`
  const head = ['Case', 'Type', 'User ID', 'User', 'Moderator ID', 'Moderator', 'Reason', 'Length (s)', 'Ends', 'Status', 'Automatic', 'Created']
  return [head, ...rows.map((c) => [c.number, c.type, c.userId, c.userName, c.moderatorId, c.moderatorName, c.reason, c.duration, c.expiresAt?.toISOString(), c.status, c.auto, c.createdAt.toISOString()])]
    .map((l) => l.map(cell).join(','))
    .join('\n')
}

/** Record what someone did in Discord itself, without the bot, as a case. */
export async function manualCase(guild: Guild, type: CaseType, user: User, moderator: GuildMember | null, reason: string, duration: number | null = null) {
  const { settings } = await modSetup(guild.id)
  if (!settings.enabled || !settings.trackManual) return
  const number = await nextNumber(guild.id)
  const row = await prisma.modCase.create({
    data: {
      guildId: guild.id, number, type, userId: user.id, userName: user.username, moderatorId: moderator?.id ?? null, moderatorName: moderator?.displayName ?? 'Unknown',
      reason: reason.slice(0, 1000), duration, expiresAt: duration ? new Date(Date.now() + duration * 1000) : null, auto: 'manual',
      // A timeout ends by itself in Discord.
      status: type === 'unban' || type === 'unmute' ? 'expired' : 'active',
    },
  })
  const view = caseView(row)
  await postLog(guild, settings, view)
  if (moderator) trackSafely(guild, moderator, `case:${type}`)
}
