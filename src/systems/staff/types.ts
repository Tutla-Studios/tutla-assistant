/** What the staff system stores and shows. Also used in the browser, so nothing here may import the bot. */
import { embedMessage, textMessage, type MessageSpec } from '@/lib/messages/message-spec'
import type { StaffPermission } from './permissions'

/** Kinds of moderation case. */
export const CASE_TYPES = {
  warn: 'Warning',
  mute: 'Mute',
  unmute: 'Unmute',
  kick: 'Kick',
  softban: 'Softban',
  tempban: 'Temporary ban',
  ban: 'Ban',
  unban: 'Unban',
  note: 'Note',
} as const
export type CaseType = keyof typeof CASE_TYPES
export const CASE_TYPE_KEYS = Object.keys(CASE_TYPES) as CaseType[]

/** What staff are measured by. Cases are counted per type, as "case:warn". */
export const METRICS = {
  messages: 'Messages sent',
  voice: 'Minutes in voice',
  support: 'Support messages sent',
  ticketsClaimed: 'Tickets claimed',
  ticketsClosed: 'Tickets closed',
  applications: 'Applications reviewed',
  giveaways: 'Giveaways hosted',
  tasks: 'Tasks done',
  reviews: 'Reviews received',
  duty: 'Minutes on duty',
  pardoned: 'Their cases that were pardoned',
  ...Object.fromEntries(Object.entries(CASE_TYPES).map(([k, v]) => [`case:${k}`, `Cases: ${v.toLowerCase()}s`])),
} as Record<string, string>
export type Metric = string

/** Metrics a quota can be set for, without the per-type cases, plus all cases together. */
export const QUOTA_METRICS: Record<string, string> = { points: 'Points', cases: 'Cases (any kind)', ...Object.fromEntries(Object.entries(METRICS).filter(([k]) => !k.startsWith('case:') && k !== 'pardoned')) }

export interface ChannelPoints {
  channelId: string
  /** Points per message there. 0 doesn't count it. */
  points: number
}

export interface StaffSettings {
  enabled: boolean
  /** Days the score counts back. */
  window: number
  points: {
    message: number
    /** Seconds before another message of the same person counts. */
    messageCooldown: number
    channels: ChannelPoints[]
    ignoredChannels: string[]
    voiceMinute: number
    support: number
    ticketClaim: number
    ticketClose: number
    application: number
    giveaway: number
    task: number
    /** Per star of a review. */
    reviewStar: number
    dutyMinute: number
    /** Taken off when one of their cases is pardoned. */
    pardoned: number
    cases: Record<CaseType, number>
  }
  /** What staff who aren't admins may see. */
  visibility: {
    leaderboard: boolean
    /** Their own points, and which metrics. */
    metrics: string[]
    otherProfiles: boolean
  }
  promotions: {
    /** "off", "suggest" (an admin approves) or "auto" (roles that don't need approval change by themselves). */
    mode: 'off' | 'suggest' | 'auto'
    demotions: 'off' | 'suggest' | 'auto'
    /** Where suggestions are posted, with buttons. */
    channelId: string | null
    /** Where promotions are announced. */
    announceChannelId: string | null
    /** Also send the member a direct message. */
    dm: boolean
    /** Keep the old role after a promotion. */
    keepOldRole: boolean
    /** Days after a denied suggestion before the same one is made again. */
    cooldownDays: number
    /** Days on a rank before a demotion can be suggested. */
    graceDays: number
    promoteMessage: MessageSpec
    demoteMessage: MessageSpec
  }
  quotas: {
    enabled: boolean
    period: 'week' | 'month'
    /** Remind those who are behind this many days before the period ends. 0 never. */
    remindDays: number
    reminder: MessageSpec
  }
  awards: {
    enabled: boolean
    period: 'week' | 'month'
    channelId: string | null
    /** Given to the winner, and taken from the last one. */
    roleId: string | null
    message: MessageSpec
    badges: boolean
  }
  loa: {
    enabled: boolean
    maxDays: number
    needsApproval: boolean
    roleId: string | null
  }
  shifts: {
    enabled: boolean
    /** Given while on duty. */
    roleId: string | null
    /** Minutes without activity before a shift ends by itself. 0 never. */
    idleMinutes: number
    /** Ping those on duty, instead of all staff, in new tickets. */
    ticketPing: boolean
  }
  reviews: {
    enabled: boolean
    /** Who may review staff: admins only, or other staff too. */
    peers: boolean
    /** Ask members to rate the help they got when their ticket closes. */
    tickets: boolean
  }
  onboarding: {
    enabled: boolean
    /** What a new staff member has to read and agree to. */
    checklist: string[]
    quiz: QuizQuestion[]
    /** Days of probation after they finish. 0 none. */
    probationDays: number
    /** What they may do before onboarding and during probation. */
    probationPermissions: StaffPermission[]
    message: MessageSpec
  }
  safety: {
    /** Most bans and kicks one staff member may do in an hour. 0 no limit. */
    banLimit: number
    /** Where admins are told about it. */
    alertChannelId: string | null
    /** A permanent ban needs a second staff member to approve it. */
    twoPersonBans: boolean
  }
  digest: {
    enabled: boolean
    channelId: string | null
  }
  /** Where every staff event is logged. */
  logChannelId: string | null
  /** Sent a JSON post for promotions, demotions and awards. */
  webhookUrl: string
}

export interface QuizQuestion {
  question: string
  options: string[]
  /** Index of the right option. */
  answer: number
}

export const DEFAULT_STAFF_SETTINGS: StaffSettings = {
  enabled: false,
  window: 30,
  points: {
    message: 1, messageCooldown: 30, channels: [], ignoredChannels: [], voiceMinute: 0.2, support: 5, ticketClaim: 5, ticketClose: 5, application: 5, giveaway: 10, task: 15, reviewStar: 2, dutyMinute: 0.1, pardoned: -10,
    cases: { warn: 5, mute: 6, unmute: 1, kick: 8, softban: 8, tempban: 10, ban: 10, unban: 2, note: 1 },
  },
  visibility: { leaderboard: true, metrics: Object.keys(METRICS), otherProfiles: false },
  promotions: {
    mode: 'suggest', demotions: 'suggest', channelId: null, announceChannelId: null, dm: true, keepOldRole: false, cooldownDays: 7, graceDays: 14,
    promoteMessage: embedMessage({ title: 'Promotion', description: 'Congratulations ${user.mention}, you were promoted to **${rank}**!', color: '#4caf7d' }),
    demoteMessage: textMessage('${user.mention}, you were moved from **${oldRank}** to **${rank}**. Your score was ${points}, and ${oldRank} needs ${needed}.'),
  },
  quotas: {
    enabled: false, period: 'week', remindDays: 2,
    reminder: textMessage('Hi ${user.name}! There are ${daysLeft} days left in this ${period}, and you still need: ${missing}.'),
  },
  awards: {
    enabled: false, period: 'week', channelId: null, roleId: null, badges: true,
    message: embedMessage({ title: 'Staff member of the ${period}', description: '${user.mention} earned the most points this ${period}: **${points}**. Thank you!', color: '#cdb17f' }),
  },
  loa: { enabled: true, maxDays: 30, needsApproval: false, roleId: null },
  shifts: { enabled: false, roleId: null, idleMinutes: 30, ticketPing: false },
  reviews: { enabled: true, peers: false, tickets: false },
  onboarding: {
    enabled: false, checklist: [], quiz: [], probationDays: 0, probationPermissions: ['warn', 'note', 'support'],
    message: textMessage('Welcome to the staff of **${server.name}**, ${user.name}! Before you start, read the checklist below.'),
  },
  safety: { banLimit: 0, alertChannelId: null, twoPersonBans: false },
  digest: { enabled: false, channelId: null },
  logChannelId: null,
  webhookUrl: '',
}

/** A stored value with the defaults filled in, also for settings added later. */
export function withDefaults(raw: unknown): StaffSettings {
  return merge(DEFAULT_STAFF_SETTINGS, raw) as StaffSettings
}

/** Values of `over` that have the type of the default, nested. Lists and messages are taken whole. */
export function merge(base: unknown, over: unknown): unknown {
  if (over === undefined || over === null) return base
  if (Array.isArray(base) || typeof base !== 'object' || base === null) {
    if (base === null) return over
    return typeof over === typeof base && Array.isArray(over) === Array.isArray(base) ? over : base
  }
  if (typeof over !== 'object' || Array.isArray(over)) return base
  // Messages are { content, embed }: take them whole.
  if ('content' in base && 'embed' in base) return 'content' in over ? over : base
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(base)) out[k] = merge(v, (over as Record<string, unknown>)[k])
  return out
}

// ── what the dashboard shows ────────────────────────────────────────────────

export interface LadderRole {
  roleId: string
  name: string
  color: string
  permissions: StaffPermission[]
  rank: number
  ladder: boolean
  parentIds: string[]
  promoteAt: number | null
  keepAt: number | null
  approval: boolean
  quota: Record<string, number>
  branch: string
  /** Members with it. */
  members: number
}

export interface StaffRow {
  userId: string
  name: string
  avatarUrl: string | null
  /** Their highest ladder role, or highest staff role. */
  rankRoleId: string | null
  points: number
  /** Points in the window before. */
  previous: number
  counts: Record<string, number>
  /** Below the minimum to keep their rank. */
  atRisk: boolean
  onLoa: boolean
  onDuty: boolean
  onProbation: boolean
  since: string
}

export interface Progress {
  /** The minimum of their rank, and how far they are. */
  keep: { roleId: string; needed: number } | null
  /** The roles they can be promoted to next. */
  next: { roleId: string; needed: number }[]
  /** What the quota of their roles asks, and how much they did, this period. */
  quota: { metric: string; needed: number; done: number }[]
  quotaPeriod: { start: string; end: string } | null
}

export interface Badge {
  id: string
  label: string
  description: string
}

export interface StaffProfile extends StaffRow {
  progress: Progress
  /** Points per day in the window, oldest first. */
  daily: { day: string; points: number }[]
  badges: Badge[]
  events: { id: number; kind: string; actorId: string | null; data: Record<string, unknown>; createdAt: string }[]
  reviews: { rating: number; comment: string; source: string; createdAt: string }[]
  rating: number | null
  loaUntil: string | null
  loaReason: string | null
  adminNotes: string | null
  roleIds: string[]
  permissions: StaffPermission[]
}

export interface TaskView {
  id: number
  title: string
  description: string
  userId: string | null
  roleId: string | null
  dueAt: string | null
  doneBy: string[]
}

export interface SuggestionView {
  id: number
  userId: string
  name: string
  kind: 'promote' | 'demote'
  fromRoleId: string | null
  toRoleIds: string[]
  points: number
  createdAt: string
}

/** Ready-made ladders, to start from. */
export const LADDER_TEMPLATES: Record<string, { label: string; roles: { name: string; parent: string | null; promoteAt: number | null; keepAt: number | null; permissions: StaffPermission[]; branch?: string }[] }> = {
  community: {
    label: 'Community: Helper → Moderator → Senior Moderator → Admin',
    roles: [
      { name: 'Helper', parent: null, promoteAt: null, keepAt: 50, permissions: ['warn', 'note', 'support'] },
      { name: 'Moderator', parent: 'Helper', promoteAt: 300, keepAt: 150, permissions: ['warn', 'note', 'support', 'mute', 'kick', 'musicBlacklist'] },
      { name: 'Senior Moderator', parent: 'Moderator', promoteAt: 800, keepAt: 400, permissions: ['warn', 'note', 'support', 'mute', 'kick', 'ban', 'pardon', 'extend', 'editReason', 'viewCases', 'manageSupport', 'musicBlacklist'] },
      { name: 'Admin', parent: 'Senior Moderator', promoteAt: null, keepAt: null, permissions: ['warn', 'note', 'support', 'mute', 'kick', 'ban', 'pardon', 'extend', 'editReason', 'viewCases', 'manageSupport', 'musicBlacklist', 'viewStaff', 'approvePromotions'] },
    ],
  },
  teams: {
    label: 'Teams: Trial → Member → Head of Development or Head of Design',
    roles: [
      { name: 'Trial Staff', parent: null, promoteAt: null, keepAt: 30, permissions: ['support', 'note'] },
      { name: 'Staff', parent: 'Trial Staff', promoteAt: 200, keepAt: 100, permissions: ['support', 'note', 'warn', 'mute'] },
      { name: 'Developer', parent: 'Staff', promoteAt: 500, keepAt: 250, permissions: ['support', 'note', 'warn', 'mute'], branch: 'Development' },
      { name: 'Head of Development', parent: 'Developer', promoteAt: 1200, keepAt: 600, permissions: ['support', 'note', 'warn', 'mute', 'kick', 'viewStaff', 'approvePromotions'], branch: 'Development' },
      { name: 'Designer', parent: 'Staff', promoteAt: 500, keepAt: 250, permissions: ['support', 'note', 'warn', 'mute'], branch: 'Design' },
      { name: 'Head of Design', parent: 'Designer', promoteAt: 1200, keepAt: 600, permissions: ['support', 'note', 'warn', 'mute', 'kick', 'viewStaff', 'approvePromotions'], branch: 'Design' },
    ],
  },
}

/** Everything the staff tabs of the dashboard get. */
export interface StaffData {
  /** The server has premium activated. Staff management only runs then. */
  premium: boolean
  settings: StaffSettings
  roles: LadderRole[]
  rows: StaffRow[]
  suggestions: SuggestionView[]
  tasks: TaskView[]
  /** What team members may do. Every permission when it was never limited. */
  teamPermissions: StaffPermission[]
  teamLimited: boolean
  ownerOnly: boolean
  isOwner: boolean
  /** The viewer may not change the staff settings, because only the owner may. */
  locked: boolean
}
