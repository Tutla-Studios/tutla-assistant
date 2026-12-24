/** Checking and saving the staff settings, roles and ladder from the dashboard. */
import type { Guild } from 'discord.js'
import { prisma } from '@/lib/database/prisma'
import { SettingError } from '@/systems/settings/builder'
import { json, line, maybePostable, object, objects, oneOf, strings, whole } from '@/systems/shared/input'
import { parseSpec } from '@/systems/shared/messages'
import { staffPermissions } from './permissions'
import { CASE_TYPE_KEYS, LADDER_TEMPLATES, QUOTA_METRICS, type QuizQuestion, type StaffSettings } from './types'
import { forgetStaffSetup, staffSetup } from './staff'
import { staffEvent } from './events'

/** A number with decimals, like points. */
const decimal = (raw: unknown, min: number, max: number, name: string): number => {
  const n = typeof raw === 'string' && raw.trim() ? Number(raw) : raw
  if (typeof n !== 'number' || !Number.isFinite(n) || n < min || n > max) throw new SettingError(`${name} has to be a number from ${min} to ${max}.`)
  return Math.round(n * 100) / 100
}

/** A role of the server, or null. One that was chosen before isn't checked again. */
function maybeRole(guild: Guild, raw: unknown, before: string | null, name: string, { give = false } = {}): string | null {
  if (!raw) return null
  if (raw === before) return before
  const role = typeof raw === 'string' ? guild.roles.cache.get(raw) : undefined
  if (!role || role.id === guild.id || role.managed) throw new SettingError(`Choose a role for ${name}.`)
  if (give && !role.editable) throw new SettingError(`Tutla Assistant can't give @${role.name}. Put its own role above that one.`)
  return role.id
}

const channel = (guild: Guild, raw: unknown, before: string | null, name: string) => maybePostable(guild, raw, before, name)

/** Only https, and not addresses inside our own network. */
function webhook(raw: unknown): string {
  const t = typeof raw === 'string' ? raw.trim() : ''
  if (!t) return ''
  let url: URL
  try {
    url = new URL(t)
  } catch {
    throw new SettingError('The webhook has to be a link.')
  }
  const host = url.hostname
  if (url.protocol !== 'https:' || host === 'localhost' || /^(\d+\.){3}\d+$/.test(host) || host.includes(':') || host.endsWith('.local') || host.endsWith('.internal')) {
    throw new SettingError('The webhook has to be an https link to a public address.')
  }
  return url.toString().slice(0, 500)
}

function quiz(raw: unknown): QuizQuestion[] {
  return objects(raw, 10, 'quiz questions').map((q, i) => {
    const options = strings(q.options, 5).map((o) => line(o, 1, 100, 'An answer'))
    if (options.length < 2) throw new SettingError(`Question ${i + 1} needs at least 2 answers.`)
    return { question: line(q.question, 1, 200, `Question ${i + 1}`), options, answer: whole(q.answer, 0, options.length - 1, `The right answer of question ${i + 1}`) }
  })
}

export function parseStaffSettings(guild: Guild, raw: unknown, now: StaffSettings): StaffSettings {
  const input = object(raw)
  const p = object(input.points)
  const cases = object(p.cases)
  const vis = object(input.visibility)
  const pro = object(input.promotions)
  const quo = object(input.quotas)
  const aw = object(input.awards)
  const loa = object(input.loa)
  const sh = object(input.shifts)
  const rev = object(input.reviews)
  const on = object(input.onboarding)
  const saf = object(input.safety)
  const dig = object(input.digest)
  const pts = (key: string, name: string) => decimal(p[key], -1000, 1000, name)
  const channels = objects(p.channels, 50, 'channels with their own points').map((c) => ({
    channelId: typeof c.channelId === 'string' && guild.channels.cache.has(c.channelId) ? c.channelId : (() => { throw new SettingError('One of the channels with its own points is gone.') })(),
    points: decimal(c.points, 0, 100, 'The points of a channel'),
  }))
  return {
    enabled: input.enabled === true,
    window: Number(oneOf(String(input.window), ['7', '14', '30', '60', '90'], 'Choose how many days the score counts.')),
    points: {
      message: decimal(p.message, 0, 100, 'The points for a message'),
      messageCooldown: whole(p.messageCooldown, 0, 3600, 'The time between messages that count'),
      channels,
      ignoredChannels: strings(p.ignoredChannels, 100).filter((id) => guild.channels.cache.has(id)),
      voiceMinute: pts('voiceMinute', 'The points for a minute in voice'),
      support: pts('support', 'The points for a support message'),
      ticketClaim: pts('ticketClaim', 'The points for claiming a ticket'),
      ticketClose: pts('ticketClose', 'The points for closing a ticket'),
      application: pts('application', 'The points for reviewing an application'),
      giveaway: pts('giveaway', 'The points for hosting a giveaway'),
      task: pts('task', 'The points for a task'),
      reviewStar: pts('reviewStar', 'The points for each star of a review'),
      dutyMinute: pts('dutyMinute', 'The points for a minute on duty'),
      pardoned: pts('pardoned', 'The points for a pardoned case'),
      cases: Object.fromEntries(CASE_TYPE_KEYS.map((t) => [t, decimal(cases[t], -1000, 1000, `The points for a ${t}`)])) as StaffSettings['points']['cases'],
    },
    visibility: {
      leaderboard: vis.leaderboard === true,
      metrics: strings(vis.metrics, 50),
      otherProfiles: vis.otherProfiles === true,
    },
    promotions: {
      mode: oneOf(pro.mode, ['off', 'suggest', 'auto'], 'Choose how promotions work.'),
      demotions: oneOf(pro.demotions, ['off', 'suggest', 'auto'], 'Choose how demotions work.'),
      channelId: channel(guild, pro.channelId, now.promotions.channelId, 'channel for suggestions'),
      announceChannelId: channel(guild, pro.announceChannelId, now.promotions.announceChannelId, 'channel for announcements'),
      dm: pro.dm === true,
      keepOldRole: pro.keepOldRole === true,
      cooldownDays: whole(pro.cooldownDays, 0, 365, 'The days before a denied suggestion comes back'),
      graceDays: whole(pro.graceDays, 0, 365, 'The days before a demotion'),
      promoteMessage: parseSpec(pro.promoteMessage, 'staffRank'),
      demoteMessage: parseSpec(pro.demoteMessage, 'staffRank'),
    },
    quotas: {
      enabled: quo.enabled === true,
      period: oneOf(quo.period, ['week', 'month'], 'Choose the quota period.'),
      remindDays: whole(quo.remindDays, 0, 27, 'The days before the end to remind'),
      reminder: parseSpec(quo.reminder, 'staffQuota'),
    },
    awards: {
      enabled: aw.enabled === true,
      period: oneOf(aw.period, ['week', 'month'], 'Choose how often the award is given.'),
      channelId: channel(guild, aw.channelId, now.awards.channelId, 'channel for awards'),
      roleId: maybeRole(guild, aw.roleId, now.awards.roleId, 'the award', { give: true }),
      message: parseSpec(aw.message, 'staffAward'),
      badges: aw.badges === true,
    },
    loa: {
      enabled: loa.enabled === true,
      maxDays: whole(loa.maxDays, 1, 365, 'The longest leave'),
      needsApproval: loa.needsApproval === true,
      roleId: maybeRole(guild, loa.roleId, now.loa.roleId, 'leave', { give: true }),
    },
    shifts: {
      enabled: sh.enabled === true,
      roleId: maybeRole(guild, sh.roleId, now.shifts.roleId, 'being on duty', { give: true }),
      idleMinutes: whole(sh.idleMinutes, 0, 1440, 'The minutes before an idle shift ends'),
      ticketPing: sh.ticketPing === true,
    },
    reviews: { enabled: rev.enabled === true, peers: rev.peers === true, tickets: rev.tickets === true },
    onboarding: {
      enabled: on.enabled === true,
      checklist: strings(on.checklist, 20).map((c) => line(c, 1, 300, 'A checklist item')),
      quiz: quiz(on.quiz),
      probationDays: whole(on.probationDays, 0, 365, 'The days of probation'),
      probationPermissions: staffPermissions(on.probationPermissions),
      message: parseSpec(on.message, 'staffWelcome'),
    },
    safety: {
      banLimit: whole(saf.banLimit, 0, 100, 'The most bans in an hour'),
      alertChannelId: channel(guild, saf.alertChannelId, now.safety.alertChannelId, 'channel for alerts'),
      twoPersonBans: saf.twoPersonBans === true,
    },
    digest: { enabled: dig.enabled === true, channelId: channel(guild, dig.channelId, now.digest.channelId, 'channel for the digest') },
    logChannelId: channel(guild, input.logChannelId, now.logChannelId, 'staff log channel'),
    webhookUrl: webhook(input.webhookUrl),
  }
}

export async function saveStaffSettings(guild: Guild, raw: unknown, actorId: string | null): Promise<void> {
  const { settings: now } = await staffSetup(guild.id)
  const next = parseStaffSettings(guild, raw, now)
  if (next.digest.enabled && !next.digest.channelId) throw new SettingError('Choose a channel for the weekly digest.')
  if (next.awards.enabled && !next.awards.channelId && !next.awards.roleId) throw new SettingError('Choose a channel or a role for the award.')
  await prisma.staffConfig.upsert({ where: { guildId: guild.id }, update: { settings: json(next) }, create: { guildId: guild.id, settings: json(next) } })
  await forgetStaffSetup(guild.id)
  await staffEvent(guild, { actorId, kind: 'settings' })
}

/** Who on the team gets which permissions, and whether only the owner may change staff settings. */
export async function saveStaffAccess(guild: Guild, raw: unknown, isOwner: boolean): Promise<void> {
  const input = object(raw)
  const { ownerOnly } = await staffSetup(guild.id)
  const nextOwnerOnly = input.ownerOnly === true
  if (nextOwnerOnly !== ownerOnly && !isOwner) throw new SettingError('Only the owner of the server can change who may change the staff settings.')
  const teamPermissions = input.teamPermissions === null ? null : staffPermissions(input.teamPermissions)
  const data = { teamPermissions: teamPermissions === null ? undefined : json(teamPermissions), ownerOnly: nextOwnerOnly }
  await prisma.staffConfig.upsert({ where: { guildId: guild.id }, update: data, create: { guildId: guild.id, ...data } })
  if (teamPermissions === null) await prisma.$executeRaw`UPDATE staff_config SET "teamPermissions" = NULL WHERE "guildId" = ${guild.id}`
  await forgetStaffSetup(guild.id)
}

const MAX_ROLES = 30

/** Replace all staff roles of a server. */
export async function saveStaffRoles(guild: Guild, raw: unknown, actorId: string | null): Promise<void> {
  const list = objects(raw, MAX_ROLES, 'staff roles')
  const ids = new Set<string>()
  const rows = list.map((r) => {
    const roleId = typeof r.roleId === 'string' ? r.roleId : ''
    const role = guild.roles.cache.get(roleId)
    if (!role || role.id === guild.id || role.managed) throw new SettingError('One of the staff roles is gone, or is a role of a bot.')
    if (ids.has(roleId)) throw new SettingError(`@${role.name} is in the list twice.`)
    ids.add(roleId)
    const ladder = r.ladder === true
    const promoteAt = r.promoteAt === null || r.promoteAt === '' || r.promoteAt === undefined ? null : whole(r.promoteAt, 0, 1_000_000, `The points to reach @${role.name}`)
    const keepAt = r.keepAt === null || r.keepAt === '' || r.keepAt === undefined ? null : whole(r.keepAt, 0, 1_000_000, `The points to keep @${role.name}`)
    if (ladder && !role.editable) throw new SettingError(`@${role.name} is on the ladder, so Tutla Assistant has to be able to give it. Put its own role above it.`)
    const quota = Object.fromEntries(Object.entries(object(r.quota)).filter(([k]) => Object.hasOwn(QUOTA_METRICS, k)).map(([k, v]) => [k, whole(v, 0, 100_000, `The quota of @${role.name}`)]).filter(([, v]) => (v as number) > 0))
    return {
      roleId,
      permissions: staffPermissions(r.permissions),
      rank: whole(r.rank, 0, 1000, `The rank of @${role.name}`),
      ladder,
      parentIds: strings(r.parentIds, 10),
      promoteAt,
      keepAt,
      approval: r.approval === true,
      quota,
      branch: line(r.branch ?? '', 0, 50, 'A branch'),
    }
  })
  for (const r of rows) {
    r.parentIds = r.parentIds.filter((id) => id !== r.roleId && ids.has(id))
    if (r.ladder && r.parentIds.some((id) => !rows.find((x) => x.roleId === id)?.ladder)) throw new SettingError('A role on the ladder can only come after other roles on the ladder.')
  }
  // A role can't be its own ancestor.
  const parents = new Map(rows.map((r) => [r.roleId, r.parentIds]))
  const cyclic = (id: string, seen: Set<string>): boolean => seen.has(id) || (parents.get(id) ?? []).some((p) => cyclic(p, new Set([...seen, id])))
  if (rows.some((r) => cyclic(r.roleId, new Set()))) throw new SettingError('The ladder goes in a circle. A role can\'t come after one that comes after it.')

  await prisma.$transaction([
    prisma.staffRole.deleteMany({ where: { guildId: guild.id, roleId: { notIn: rows.map((r) => r.roleId) } } }),
    ...rows.map(({ roleId, parentIds, quota, permissions, ...rest }) => {
      const data = { ...rest, parentIds: json(parentIds), quota: json(quota), permissions: json(permissions) }
      return prisma.staffRole.upsert({ where: { guildId_roleId: { guildId: guild.id, roleId } }, update: data, create: { guildId: guild.id, roleId, ...data } })
    }),
  ])
  await forgetStaffSetup(guild.id)
  await staffEvent(guild, { actorId, kind: 'roles', text: `${rows.length} staff roles` })
}

/** Make the roles of a ready-made ladder in Discord, and put them on the ladder. */
export async function applyLadderTemplate(guild: Guild, template: unknown, actorId: string | null): Promise<void> {
  const t = typeof template === 'string' ? LADDER_TEMPLATES[template] : undefined
  if (!t) throw new SettingError('Choose a ladder to start from.')
  const setup = await staffSetup(guild.id)
  if (setup.roles.length + t.roles.length > MAX_ROLES) throw new SettingError(`A server can have at most ${MAX_ROLES} staff roles.`)
  const me = guild.members.me
  if (!me?.permissions.has('ManageRoles')) throw new SettingError('Tutla Assistant needs the Manage Roles permission to make the roles.')
  const made = new Map<string, string>()
  const base = Math.max(0, ...setup.roles.map((r) => r.rank)) + 1
  for (const [i, r] of t.roles.entries()) {
    const existing = guild.roles.cache.find((x) => x.name === r.name && x.editable)
    const role = existing ?? (await guild.roles.create({ name: r.name, reason: `Staff ladder made by ${actorId ? `<@${actorId}>` : 'the dashboard'}` }))
    made.set(r.name, role.id)
    const data = {
      permissions: json(r.permissions), rank: base + i, ladder: true, parentIds: json(r.parent ? [made.get(r.parent)] : []),
      promoteAt: r.promoteAt, keepAt: r.keepAt, approval: true, quota: json({}), branch: r.branch ?? '',
    }
    await prisma.staffRole.upsert({ where: { guildId_roleId: { guildId: guild.id, roleId: role.id } }, update: data, create: { guildId: guild.id, roleId: role.id, ...data } })
  }
  await forgetStaffSetup(guild.id)
  await staffEvent(guild, { actorId, kind: 'roles', text: `Made the ladder: ${t.label}` })
}
