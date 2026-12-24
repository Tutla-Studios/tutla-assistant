/** Checking and saving the moderation and automod settings, and the command rules. */
import type { Guild } from 'discord.js'
import { prisma } from '@/lib/database/prisma'
import { SettingError } from '@/systems/settings/builder'
import { json, knownRoles, line, maybePostable, object, objects, oneOf, phrases, strings, whole } from '@/systems/shared/input'
import { parseSpec } from '@/systems/shared/messages'
import { staffEvent } from '@/systems/staff/events'
import { forgetModSetup, modSetup } from './cases'
import { forgetCommandRules } from './rules'
import { CASE_TYPE_KEYS, PUNISHMENTS, SPECIAL_KINDS, type AutomodActions, type AutomodBase, type AutomodModule, type AutomodSettings, type DmKind, type ModSettings, type PerType, type Punishment, type PunishRule, type SpecialKind } from './types'

const DM_KINDS: DmKind[] = ['warn', 'mute', 'unmute', 'kick', 'softban', 'tempban', 'ban', 'unban']

function maybeRole(guild: Guild, raw: unknown, before: string | null, name: string): string | null {
  if (!raw) return null
  if (raw === before) return before
  const role = typeof raw === 'string' ? guild.roles.cache.get(raw) : undefined
  if (!role || role.id === guild.id || role.managed) throw new SettingError(`Choose a role for ${name}.`)
  if (!role.editable) throw new SettingError(`Tutla Assistant can't give @${role.name}. Put its own role above that one.`)
  return role.id
}

const channels = (guild: Guild, raw: unknown) => strings(raw, 100).filter((id) => guild.channels.cache.has(id))

function automodActions(guild: Guild, raw: unknown): AutomodActions {
  const a = object(raw)
  const roleId = typeof a.roleId === 'string' && a.roleId ? a.roleId : null
  const role = roleId ? guild.roles.cache.get(roleId) : undefined
  if (roleId && (!role || !role.editable || role.managed || role.id === guild.id)) throw new SettingError(`Tutla Assistant can't give ${role ? `@${role.name}` : 'that role'}. Put its own role above it.`)
  return {
    delete: a.delete === true, warn: a.warn === true, mute: whole(a.mute ?? 0, 0, 40_320, 'The minutes of mute'), kick: a.kick === true, ban: a.ban === true, notify: a.notify === true,
    report: a.report === true, roleId: role?.id ?? null, dm: line(a.dm ?? '', 0, 1000, 'The message to them'),
  }
}

function automodBase(guild: Guild, raw: Record<string, unknown>): AutomodBase {
  const steps = objects(raw.steps, 5, 'stronger steps').map((st) => ({
    times: whole(st.times, 2, 100, 'The times of a step'),
    minutes: whole(st.minutes, 1, 1440, 'The minutes of a step'),
    actions: automodActions(guild, st.actions),
  })).sort((a, b) => a.times - b.times)
  return { enabled: raw.enabled === true, exemptRoles: knownRoles(guild, raw.exemptRoles), exemptChannels: channels(guild, raw.exemptChannels), actions: automodActions(guild, raw.actions), steps }
}

function special(guild: Guild, raw: unknown) {
  const kinds = Object.keys(SPECIAL_KINDS) as SpecialKind[]
  return objects(raw, 50, 'special channels').map((c) => {
    if (typeof c.channelId !== 'string' || !guild.channels.cache.has(c.channelId)) throw new SettingError('Choose a channel for each special channel.')
    const allow = strings(c.allow, kinds.length).filter((k): k is SpecialKind => (kinds as string[]).includes(k))
    if (!allow.length) throw new SettingError('Choose what may be posted in each special channel.')
    return { channelId: c.channelId, allow }
  })
}

function domain(raw: string): string {
  const d = raw.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '').replace(/^www\./, '')
  if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(d)) throw new SettingError(`"${raw}" isn't a website, like example.com.`)
  return d
}

function parseAutomod(guild: Guild, raw: unknown, now: AutomodSettings): AutomodSettings {
  const a = object(raw)
  const m = (k: AutomodModule) => object(a[k])
  const raid = object(a.raid)
  const discord = object(a.discord)
  const esc = object(a.escalate)
  return {
    spam: { ...automodBase(guild, m('spam')), messages: whole(m('spam').messages, 2, 50, 'The messages for spam'), seconds: whole(m('spam').seconds, 1, 120, 'The seconds for spam') },
    duplicates: { ...automodBase(guild, m('duplicates')), count: whole(m('duplicates').count, 2, 20, 'The repeats'), seconds: whole(m('duplicates').seconds, 5, 600, 'The seconds for repeats') },
    caps: { ...automodBase(guild, m('caps')), percent: whole(m('caps').percent, 30, 100, 'The share of capitals'), minLength: whole(m('caps').minLength, 3, 500, 'The shortest message for capitals') },
    mentions: { ...automodBase(guild, m('mentions')), max: whole(m('mentions').max, 1, 50, 'The most mentions') },
    emojis: { ...automodBase(guild, m('emojis')), max: whole(m('emojis').max, 1, 100, 'The most emojis') },
    invites: { ...automodBase(guild, m('invites')), allowOwn: m('invites').allowOwn === true },
    links: { ...automodBase(guild, m('links')), mode: oneOf(m('links').mode, ['block', 'allow'], 'Choose which links are blocked.'), domains: [...new Set(strings(m('links').domains, 200).map(domain))] },
    zalgo: automodBase(guild, m('zalgo')),
    newlines: { ...automodBase(guild, m('newlines')), max: whole(m('newlines').max, 2, 200, 'The most lines') },
    attachments: { ...automodBase(guild, m('attachments')), max: whole(m('attachments').max, 1, 50, 'The most files'), seconds: whole(m('attachments').seconds, 1, 600, 'The seconds for files') },
    words: {
      ...automodBase(guild, m('words')),
      words: phrases(m('words').words),
      groups: objects(m('words').groups, 20, 'word groups').map((g) => ({ name: line(g.name, 1, 50, 'The name of a word group'), words: phrases(g.words), actions: automodActions(guild, g.actions) })),
    },
    channelSpam: { ...automodBase(guild, m('channelSpam')), channels: whole(m('channelSpam').channels, 2, 20, 'The channels for channel spam'), seconds: whole(m('channelSpam').seconds, 1, 300, 'The seconds for channel spam') },
    characters: { ...automodBase(guild, m('characters')), max: whole(m('characters').max, 10, 4000, 'The most characters') },
    polls: automodBase(guild, m('polls')),
    special: { ...automodBase(guild, m('special')), channels: special(guild, m('special').channels) },
    raid: {
      enabled: raid.enabled === true,
      joins: whole(raid.joins, 3, 500, 'The joins for a raid'),
      seconds: whole(raid.seconds, 1, 600, 'The seconds for a raid'),
      action: oneOf(raid.action, ['alert', 'kick', 'ban', 'timeout'], 'Choose what happens in a raid.'),
      alertChannelId: maybePostable(guild, raid.alertChannelId, now.raid.alertChannelId, 'channel for raid alerts'),
      minutes: whole(raid.minutes, 1, 1440, 'The minutes a raid lasts'),
    },
    discord: { enabled: discord.enabled === true, action: oneOf(discord.action, ['note', 'warn', 'mute'], "Choose what happens after Discord's AutoMod."), duration: whole(discord.duration, 1, 40_320, 'The minutes of mute') },
    escalate: {
      enabled: esc.enabled === true,
      count: whole(esc.count, 2, 100, 'The number of things caught'),
      minutes: whole(esc.minutes, 1, 1440, 'The minutes they count'),
      action: oneOf(esc.action, PUNISHMENTS.filter((p) => p !== 'warn'), 'Choose what happens.') as AutomodSettings['escalate']['action'],
      duration: whole(esc.duration, 1, 525_600, 'The minutes it lasts'),
    },
  }
}

function rules(raw: unknown): PunishRule[] {
  return objects(raw, 20, 'punishment rules').map((r) => ({
    warnings: whole(r.warnings, 1, 100, 'The warnings of a rule'),
    withinDays: whole(r.withinDays ?? 0, 0, 3650, 'The days of a rule'),
    action: oneOf(r.action, ['mute', 'kick', 'softban', 'tempban', 'ban'], 'Choose what a rule does.'),
    duration: whole(r.duration ?? 0, 0, 525_600, 'The minutes of a rule'),
  }))
}

function perType(guild: Guild, raw: unknown): Record<Punishment, PerType> {
  const all = object(raw)
  return Object.fromEntries(PUNISHMENTS.map((t) => {
    const p = object(all[t])
    return [t, { reason: line(p.reason ?? '', 0, 500, 'A default reason'), minutes: whole(p.minutes ?? 0, 0, 525_600, 'A default length'), forceReason: p.forceReason === true, immune: knownRoles(guild, p.immune), review: p.review === true }]
  })) as Record<Punishment, PerType>
}

export function parseModSettings(guild: Guild, raw: unknown, now: ModSettings): ModSettings {
  const input = object(raw)
  const lock = object(input.lock)
  const reports = object(input.reports)
  const errors = object(input.errors)
  const history = object(input.history)
  const privacy = object(input.privacy)
  const dm = object(input.dm)
  const messages = object(input.messages)
  const appeals = object(input.appeals)
  const aliases = object(input.aliases)
  const parsedRules = rules(input.rules)
  for (const r of parsedRules) if ((r.action === 'mute' || r.action === 'tempban') && !r.duration) throw new SettingError(`The rule for ${r.warnings} warnings needs a length.`)
  const aliasMap: Record<string, string[]> = {}
  const taken = new Set<string>()
  for (const [command, list] of Object.entries(aliases)) {
    const names = strings(list, 10).map((n) => n.trim().toLowerCase()).filter((n) => /^[\p{L}\p{N}_-]{1,32}$/u.test(n))
    for (const n of names) {
      if (taken.has(n)) throw new SettingError(`"${n}" is the alias of two commands.`)
      taken.add(n)
    }
    if (names.length && /^[a-z]+$/.test(command)) aliasMap[command] = names
  }
  return {
    enabled: input.enabled === true,
    logChannelId: maybePostable(guild, input.logChannelId, now.logChannelId, 'channel for cases'),
    dm: Object.fromEntries(DM_KINDS.map((k) => [k, dm[k] === true])) as ModSettings['dm'],
    messages: Object.fromEntries(DM_KINDS.map((k) => [k, parseSpec(messages[k], 'modCase')])) as ModSettings['messages'],
    publicReply: input.publicReply === true,
    deleteCommand: input.deleteCommand === true,
    reasons: objects(input.reasons, 50, 'reasons').map((r) => ({ name: line(r.name, 1, 30, 'The name of a reason').toLowerCase().replace(/\s+/g, '-'), text: line(r.text, 1, 500, 'A reason') })),
    requireReason: input.requireReason === true,
    warnExpiryDays: whole(input.warnExpiryDays, 0, 3650, 'The days a warning counts'),
    rules: parsedRules,
    muteRoleId: maybeRole(guild, input.muteRoleId, now.muteRoleId, 'muting'),
    defaultMuteMinutes: whole(input.defaultMuteMinutes, 1, 40_320, 'The minutes of a mute'),
    protectedRoleIds: knownRoles(guild, input.protectedRoleIds),
    deleteDays: whole(input.deleteDays, 0, 7, 'The days of messages to delete'),
    trackManual: input.trackManual === true,
    appeals: {
      enabled: appeals.enabled === true,
      channelId: maybePostable(guild, appeals.channelId, now.appeals.channelId, 'channel for appeals'),
      types: strings(appeals.types, 10).filter((t): t is (typeof CASE_TYPE_KEYS)[number] => (CASE_TYPE_KEYS as string[]).includes(t)),
      cooldownHours: whole(appeals.cooldownHours, 0, 8760, 'The hours between appeals'),
      question: line(appeals.question, 1, 45, 'The question of appeals'),
      accepted: parseSpec(appeals.accepted, 'modCase'),
      denied: parseSpec(appeals.denied, 'modCase'),
    },
    aliases: aliasMap,
    automod: parseAutomod(guild, input.automod, now.automod),
    perType: perType(guild, input.perType),
    useHierarchy: input.useHierarchy === true,
    deleteProof: input.deleteProof === true,
    logExpired: input.logExpired === true,
    history: { keep: history.keep === true, deleted: history.deleted === true },
    privacy: { showModerator: privacy.showModerator === true, showEvidence: privacy.showEvidence === true },
    lock: {
      roleIds: knownRoles(guild, lock.roleIds),
      channelIds: channels(guild, lock.channelIds),
      threads: lock.threads === true,
      reactions: lock.reactions === true,
      lockMessage: line(lock.lockMessage ?? '', 0, 1000, 'The lock message'),
      unlockMessage: line(lock.unlockMessage ?? '', 0, 1000, 'The unlock message'),
    },
    reports: {
      enabled: reports.enabled === true,
      channelId: maybePostable(guild, reports.channelId, now.reports.channelId, 'channel for reports'),
      pingRoleId: typeof reports.pingRoleId === 'string' && guild.roles.cache.has(reports.pingRoleId) ? reports.pingRoleId : null,
      dmReporter: reports.dmReporter === true,
      cooldownSeconds: whole(reports.cooldownSeconds ?? 0, 0, 86_400, 'The seconds between reports'),
      blocked: strings(reports.blocked, 500).filter((id) => /^\d{15,21}$/.test(id)),
    },
    errors: { notFound: errors.notFound === true, wrongUsage: errors.wrongUsage === true, noPermission: errors.noPermission === true, disabled: errors.disabled === true },
  }
}

export async function saveModSettings(guild: Guild, raw: unknown, actorId: string | null): Promise<void> {
  const { settings: now } = await modSetup(guild.id)
  const next = parseModSettings(guild, raw, now)
  if (next.appeals.enabled && !next.appeals.channelId) throw new SettingError('Choose a channel for appeals.')
  if (next.automod.raid.enabled && next.automod.raid.action === 'alert' && !next.automod.raid.alertChannelId) throw new SettingError('Choose a channel for raid alerts.')
  if (next.reports.enabled && !next.reports.channelId) throw new SettingError('Choose a channel for reports.')
  await prisma.modConfig.upsert({ where: { guildId: guild.id }, update: { settings: json(next) }, create: { guildId: guild.id, settings: json(next) } })
  forgetModSetup(guild.id)
  await staffEvent(guild, { actorId, kind: 'settings', text: 'Moderation settings' })
}


const MAX_RULES = 50

/** Replace the command rules of a server. */
export async function saveCommandRules(guild: Guild, raw: unknown): Promise<void> {
  const list = objects(raw, MAX_RULES, 'command rules').map((r) => ({
    command: line(r.command, 1, 64, 'The command of a rule').toLowerCase().replace(/^[/!]+/, ''),
    allowRoles: json(knownRoles(guild, r.allowRoles)),
    denyRoles: json(knownRoles(guild, r.denyRoles)),
    allowChannels: json(channels(guild, r.allowChannels)),
    denyChannels: json(channels(guild, r.denyChannels)),
    versions: oneOf(r.versions ?? 'both', ['both', 'slash', 'text', 'off'], 'Choose which versions of the command are on.'),
    cooldown: whole(r.cooldown ?? 0, 0, 86_400, 'The cooldown'),
    ephemeral: r.ephemeral === true,
    deleteInput: r.deleteInput == null || r.deleteInput === '' ? null : whole(r.deleteInput, 0, 3600, 'The seconds before the command is deleted'),
    deleteOutput: r.deleteOutput == null || r.deleteOutput === '' ? null : whole(r.deleteOutput, 1, 3600, 'The seconds before the answer is deleted'),
  }))
  await prisma.$transaction([
    prisma.commandRule.deleteMany({ where: { guildId: guild.id } }),
    prisma.commandRule.createMany({ data: list.map((r) => ({ guildId: guild.id, ...r })) }),
  ])
  forgetCommandRules(guild.id)
}
