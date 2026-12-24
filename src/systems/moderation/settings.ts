/** Checking and saving the moderation and automod settings, and the command rules. */
import type { Guild } from 'discord.js'
import { prisma } from '@/lib/database/prisma'
import { SettingError } from '@/systems/settings/builder'
import { json, knownRoles, line, maybePostable, object, objects, oneOf, phrases, strings, whole } from '@/systems/shared/input'
import { parseSpec } from '@/systems/shared/messages'
import { staffEvent } from '@/systems/staff/events'
import { forgetModSetup, modSetup } from './cases'
import { forgetCommandRules } from './rules'
import { CASE_TYPE_KEYS, PUNISHMENTS, type AutomodActions, type AutomodBase, type AutomodModule, type AutomodSettings, type DmKind, type ModSettings, type PunishRule } from './types'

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

function automodActions(raw: unknown): AutomodActions {
  const a = object(raw)
  return { delete: a.delete === true, warn: a.warn === true, mute: whole(a.mute ?? 0, 0, 40_320, 'The minutes of mute'), kick: a.kick === true, ban: a.ban === true, notify: a.notify === true }
}

function automodBase(guild: Guild, raw: Record<string, unknown>): AutomodBase {
  return { enabled: raw.enabled === true, exemptRoles: knownRoles(guild, raw.exemptRoles), exemptChannels: channels(guild, raw.exemptChannels), actions: automodActions(raw.actions) }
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
    words: { ...automodBase(guild, m('words')), words: phrases(m('words').words) },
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

export function parseModSettings(guild: Guild, raw: unknown, now: ModSettings): ModSettings {
  const input = object(raw)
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
  }
}

export async function saveModSettings(guild: Guild, raw: unknown, actorId: string | null): Promise<void> {
  const { settings: now } = await modSetup(guild.id)
  const next = parseModSettings(guild, raw, now)
  if (next.appeals.enabled && !next.appeals.channelId) throw new SettingError('Choose a channel for appeals.')
  if (next.automod.raid.enabled && next.automod.raid.action === 'alert' && !next.automod.raid.alertChannelId) throw new SettingError('Choose a channel for raid alerts.')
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
  }))
  await prisma.$transaction([
    prisma.commandRule.deleteMany({ where: { guildId: guild.id } }),
    prisma.commandRule.createMany({ data: list.map((r) => ({ guildId: guild.id, ...r })) }),
  ])
  forgetCommandRules(guild.id)
}
