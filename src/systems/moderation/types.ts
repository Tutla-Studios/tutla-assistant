/** What moderation stores. Also used in the browser, so nothing here may import the bot. */
import { embedMessage, textMessage, type MessageSpec } from '@/lib/messages/message-spec'
import { merge } from '@/systems/staff/types'
import type { CaseType } from '@/systems/staff/types'

export { CASE_TYPES, CASE_TYPE_KEYS, type CaseType } from '@/systems/staff/types'

/** What can be done to someone by a rule, by hand or by automod. */
export type Punishment = 'warn' | 'mute' | 'kick' | 'softban' | 'tempban' | 'ban'
export const PUNISHMENTS: Punishment[] = ['warn', 'mute', 'kick', 'softban', 'tempban', 'ban']

export interface PunishRule {
  /** When someone reaches this many active warnings... */
  warnings: number
  /** ...within this many days (0: all of them)... */
  withinDays: number
  /** ...this happens. */
  action: Exclude<Punishment, 'warn'>
  /** Minutes, for mutes and temporary bans. */
  duration: number
}

/** What automod does when a module catches something. */
export interface AutomodActions {
  delete: boolean
  /** A warning, which also counts for the punishment rules. */
  warn: boolean
  /** Minutes of mute. 0 none. */
  mute: number
  kick: boolean
  ban: boolean
  /** Tell them in the channel, for a few seconds. */
  notify: boolean
}

export interface AutomodBase {
  enabled: boolean
  exemptRoles: string[]
  exemptChannels: string[]
  actions: AutomodActions
}

export interface AutomodSettings {
  spam: AutomodBase & { messages: number; seconds: number }
  duplicates: AutomodBase & { count: number; seconds: number }
  caps: AutomodBase & { percent: number; minLength: number }
  mentions: AutomodBase & { max: number }
  emojis: AutomodBase & { max: number }
  invites: AutomodBase & { allowOwn: boolean }
  links: AutomodBase & { mode: 'block' | 'allow'; domains: string[] }
  zalgo: AutomodBase
  newlines: AutomodBase & { max: number }
  attachments: AutomodBase & { max: number; seconds: number }
  words: AutomodBase & { words: string[] }
  /** Many people joining at once. */
  raid: { enabled: boolean; joins: number; seconds: number; action: 'alert' | 'kick' | 'ban' | 'timeout'; alertChannelId: string | null; minutes: number }
  /** When Discord's own AutoMod blocks something, also do this. */
  discord: { enabled: boolean; action: 'note' | 'warn' | 'mute'; duration: number }
  /** After this many things caught within the minutes, also do the action. */
  escalate: { enabled: boolean; count: number; minutes: number; action: Exclude<Punishment, 'warn'>; duration: number }
}

export type AutomodModule = Exclude<keyof AutomodSettings, 'raid' | 'discord' | 'escalate'>
export const AUTOMOD_MODULES: Record<AutomodModule, { label: string; description: string }> = {
  spam: { label: 'Spam', description: 'Many messages in a short time' },
  duplicates: { label: 'Repeated messages', description: 'The same message again and again' },
  caps: { label: 'Capital letters', description: 'Messages that are mostly in capitals' },
  mentions: { label: 'Mass mentions', description: 'Too many people or roles mentioned at once' },
  emojis: { label: 'Emoji spam', description: 'Too many emojis in one message' },
  invites: { label: 'Invites', description: 'Links to other Discord servers' },
  links: { label: 'Links', description: 'Links, or links to some websites' },
  zalgo: { label: 'Zalgo text', description: 'T̷e̸x̵t̶ ̴w̵i̶t̸h̷ marks piled on top' },
  newlines: { label: 'Walls of text', description: 'Too many lines in one message' },
  attachments: { label: 'File spam', description: 'Many files in a short time' },
  words: { label: 'Words', description: 'Words that aren\'t allowed' },
}

export type DmKind = Exclude<CaseType, 'note'>

export interface ModSettings {
  enabled: boolean
  /** Where cases are posted. */
  logChannelId: string | null
  /** Send the member a message about it. */
  dm: Record<DmKind, boolean>
  messages: Record<DmKind, MessageSpec>
  /** Say in the channel what was done, or only answer the moderator. */
  publicReply: boolean
  /** Delete the moderator's text command. */
  deleteCommand: boolean
  /** Reasons by short name: `!!warn @user spam` becomes the text of "spam". */
  reasons: { name: string; text: string }[]
  requireReason: boolean
  /** Days before a warning stops counting. 0 never. */
  warnExpiryDays: number
  rules: PunishRule[]
  /** Mute with this role instead of a timeout, which can also be longer than 28 days. */
  muteRoleId: string | null
  defaultMuteMinutes: number
  /** Members with these roles can't be punished by the bot. */
  protectedRoleIds: string[]
  /** Days of messages to delete when banning. */
  deleteDays: number
  /** Make cases for what is done in Discord itself, without the bot. */
  trackManual: boolean
  appeals: {
    enabled: boolean
    channelId: string | null
    types: CaseType[]
    /** Hours before someone may appeal the same case again. */
    cooldownHours: number
    question: string
    accepted: MessageSpec
    denied: MessageSpec
  }
  /** Text command names with more names: { warn: ["w"] }. */
  aliases: Record<string, string[]>
  automod: AutomodSettings
}

const actions = (a: Partial<AutomodActions> = {}): AutomodActions => ({ delete: true, warn: false, mute: 0, kick: false, ban: false, notify: true, ...a })
const base = (a?: Partial<AutomodActions>): AutomodBase => ({ enabled: false, exemptRoles: [], exemptChannels: [], actions: actions(a) })

const dm = (what: string, color: string) =>
  embedMessage({ title: `You were ${what} in \${server.name}`, description: 'Reason: ${case.reason || "none given"}\n${case.duration}\n${appeal}', color, footer: 'Case ${case.number}' })

export const DEFAULT_MOD_SETTINGS: ModSettings = {
  enabled: true,
  logChannelId: null,
  dm: { warn: true, mute: true, unmute: false, kick: true, softban: true, tempban: true, ban: true, unban: false },
  messages: {
    warn: dm('warned', '#d9a441'),
    mute: dm('muted', '#d9a441'),
    unmute: textMessage('You are no longer muted in **${server.name}**.'),
    kick: dm('kicked', '#d95757'),
    softban: dm('kicked', '#d95757'),
    tempban: dm('banned', '#d95757'),
    ban: dm('banned', '#d95757'),
    unban: textMessage('You were unbanned from **${server.name}**.'),
  },
  publicReply: true,
  deleteCommand: false,
  reasons: [
    { name: 'spam', text: 'Spamming' },
    { name: 'rude', text: 'Being rude to other members' },
    { name: 'ads', text: 'Advertising without permission' },
  ],
  requireReason: false,
  warnExpiryDays: 30,
  rules: [
    { warnings: 3, withinDays: 30, action: 'mute', duration: 60 },
    { warnings: 5, withinDays: 30, action: 'tempban', duration: 1440 },
  ],
  muteRoleId: null,
  defaultMuteMinutes: 60,
  protectedRoleIds: [],
  deleteDays: 0,
  trackManual: true,
  appeals: {
    enabled: false, channelId: null, types: ['warn', 'mute', 'tempban', 'ban'], cooldownHours: 24,
    question: 'Why should this be taken back?',
    accepted: textMessage('Your appeal for case ${case.number} in **${server.name}** was accepted.'),
    denied: textMessage('Your appeal for case ${case.number} in **${server.name}** was denied.'),
  },
  aliases: { warn: ['w'], mute: ['m'], ban: ['b'], kick: ['k'], cases: ['modlogs', 'warnings'] },
  automod: {
    spam: { ...base({ mute: 10 }), messages: 6, seconds: 5 },
    duplicates: { ...base(), count: 3, seconds: 30 },
    caps: { ...base(), percent: 70, minLength: 12 },
    mentions: { ...base({ warn: true }), max: 5 },
    emojis: { ...base(), max: 10 },
    invites: { ...base({ warn: true }), allowOwn: true },
    links: { ...base(), mode: 'block', domains: [] },
    zalgo: base(),
    newlines: { ...base(), max: 15 },
    attachments: { ...base(), max: 5, seconds: 10 },
    words: { ...base({ warn: true }), words: [] },
    raid: { enabled: false, joins: 10, seconds: 10, action: 'alert', alertChannelId: null, minutes: 10 },
    discord: { enabled: false, action: 'note', duration: 10 },
    escalate: { enabled: false, count: 3, minutes: 10, action: 'mute', duration: 30 },
  },
}

export function withModDefaults(raw: unknown): ModSettings {
  const settings = merge(DEFAULT_MOD_SETTINGS, raw) as ModSettings
  // Aliases are for any command, not only the ones in the defaults.
  const aliases = raw && typeof raw === 'object' ? (raw as { aliases?: unknown }).aliases : undefined
  if (aliases && typeof aliases === 'object' && !Array.isArray(aliases)) settings.aliases = aliases as Record<string, string[]>
  return settings
}

export interface CaseView {
  id: number
  number: number
  type: CaseType
  userId: string
  userName: string
  moderatorId: string | null
  moderatorName: string
  reason: string
  evidence: Evidence
  duration: number | null
  expiresAt: string | null
  status: 'active' | 'expired' | 'pardoned' | 'pending' | 'denied'
  auto: string | null
  pardonedBy: string | null
  pardonReason: string | null
  appealStatus: string | null
  appeal: string | null
  createdAt: string
}

export interface Evidence {
  content?: string
  attachments?: string[]
  messageUrl?: string
}

export interface CaseQuery {
  user?: string
  moderator?: string
  type?: CaseType | ''
  status?: string
  from?: string
  to?: string
  text?: string
  page?: number
}

/** "1 day", "2 hours 30 minutes" from seconds. */
export function spellDuration(seconds: number | null): string {
  if (!seconds) return ''
  const parts: string[] = []
  let left = seconds
  for (const [unit, size] of [['week', 604_800], ['day', 86_400], ['hour', 3600], ['minute', 60], ['second', 1]] as const) {
    const n = Math.floor(left / size)
    if (n) parts.push(`${n} ${unit}${n === 1 ? '' : 's'}`)
    left -= n * size
    if (parts.length === 2) break
  }
  return parts.join(' ')
}

export interface CommandRuleView {
  command: string
  allowRoles: string[]
  denyRoles: string[]
  allowChannels: string[]
  denyChannels: string[]
  versions: 'both' | 'slash' | 'text' | 'off'
}

/** What the moderation tabs of the dashboard get. Cases are loaded when they are looked at. */
export interface ModData {
  settings: ModSettings
  rules: CommandRuleView[]
  /** The text commands there are, for aliases and rules. */
  commands: string[]
  prefix: string
}
