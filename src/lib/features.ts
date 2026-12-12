/** What the moderation, role, form, ticket, giveaway and level features store. Also used in the browser. */
import type { MessageSpec } from './message-spec'

// ── auto delete ──────────────────────────────────────────────────────────────

export interface AutoDeleteRule {
  id: number
  name: string
  enabled: boolean
  channelIds: string[]
  swears: boolean
  nonAscii: boolean
  words: string[]
  regex: string | null
  delay: number
  warning: MessageSpec | null
}

// ── autoban ──────────────────────────────────────────────────────────────────

export type AutoBanAction = 'ban' | 'kick' | 'timeout'

export interface AutoBanConfig {
  enabled: boolean
  action: AutoBanAction
  minAgeDays: number
  noAvatar: boolean
  randomName: boolean
  words: string[]
  regex: string | null
  needed: number
  channelId: string | null
}

export const NO_AUTOBAN: AutoBanConfig = { enabled: false, action: 'ban', minAgeDays: 7, noAvatar: true, randomName: true, words: [], regex: null, needed: 2, channelId: null }

/** How many signs are looked at. Names count once, however they are checked. */
export const signCount = (c: AutoBanConfig) => Number(c.minAgeDays > 0) + Number(c.noAvatar) + Number(c.randomName) + Number(c.words.length > 0 || !!c.regex)

// ── auto messages and roles ──────────────────────────────────────────────────

export interface AutoMessageConfig {
  id: number
  name: string
  enabled: boolean
  channelId: string
  message: MessageSpec
  minutes: number
  replace: boolean
  skipQuiet: boolean
}

export interface AutoRoleConfig {
  roleIds: string[]
  botRoleIds: string[]
}

export interface RoleOption {
  roleId: string
  label: string
  emoji: string
  emojiKey: string
}

export interface ReactionRoleConfig {
  id: number
  name: string
  channelId: string
  message: MessageSpec
  style: 'buttons' | 'dropdown' | 'reactions'
  mode: 'toggle' | 'single' | 'keep'
  options: RoleOption[]
  messageId: string | null
}

// ── forms ────────────────────────────────────────────────────────────────────

export interface FormQuestion {
  label: string
  type: 'short' | 'long' | 'choice'
  required: boolean
  choices: string[]
}

export interface FormConfig {
  id: number
  name: string
  enabled: boolean
  style: 'modal' | 'course'
  questions: FormQuestion[]
  submissionChannelId: string
  application: boolean
  roleIds: string[]
  reviewerRoleIds: string[]
  pingReviewers: boolean
  requiredRoleIds: string[]
  cooldownDays: number
  acceptMessage: MessageSpec
  rejectMessage: MessageSpec
  channelId: string | null
  message: MessageSpec
  button: string
  messageId: string | null
}

export type SubmissionStatus = 'open' | 'accepted' | 'rejected' | 'done'

export interface SubmissionEntry {
  id: number
  formId: number
  form: string
  userId: string
  username: string
  avatarUrl: string | null
  answers: { question: string; answer: string }[]
  status: SubmissionStatus
  reason: string | null
  reviewerName: string | null
  /** ISO */
  createdAt: string
  /** The message about it in Discord. */
  url: string | null
}

export const FORM_LIMITS = { questions: 25, label: 300, choices: 25, choice: 100, short: 300, long: 1500 } as const

// ── tickets ──────────────────────────────────────────────────────────────────

export interface TicketOption {
  label: string
  description: string
  emoji: string
}

export interface TicketPanelConfig {
  id: number
  name: string
  enabled: boolean
  channelId: string
  message: MessageSpec
  style: 'dropdown' | 'buttons'
  options: TicketOption[]
  kind: 'thread' | 'channel'
  categoryId: string | null
  staffRoleIds: string[]
  pingStaff: boolean
  askReason: boolean
  openMessage: MessageSpec
  limit: number
  transcriptChannelId: string | null
  messageId: string | null
}

// ── giveaways ────────────────────────────────────────────────────────────────

export interface GiveawayEntryView {
  id: number
  prize: string
  channelId: string
  winners: number
  entries: number
  hostName: string
  endsAt: string
  endedAt: string | null
  winnerNames: string[]
  url: string | null
}

// ── levels ───────────────────────────────────────────────────────────────────

export interface LevelsConfig {
  enabled: boolean
  minXp: number
  maxXp: number
  cooldown: number
  voiceXp: number
  announce: 'same' | 'channel' | 'dm' | 'off'
  channelId: string | null
  message: MessageSpec
  rewards: { level: number; roleId: string }[]
  stack: boolean
  ignoredChannels: string[]
  ignoredRoles: string[]
  boosts: { roleId: string; percent: number }[]
}

export interface LeaderboardEntry {
  userId: string
  name: string
  avatarUrl: string | null
  level: number
  xp: number
  messages: number
  voiceMinutes: number
}

/** XP to get from this level to the next. */
export const xpForNext = (level: number) => 5 * level * level + 50 * level + 100

/** All the XP needed to reach a level. */
export function xpForLevel(level: number): number {
  let xp = 0
  for (let l = 0; l < level; l++) xp += xpForNext(l)
  return xp
}

export const MAX_LEVEL = 500
export const MAX_XP = xpForLevel(MAX_LEVEL)

export function levelOf(xp: number): { level: number; into: number; next: number } {
  let level = 0
  let into = xp
  while (level < MAX_LEVEL && into >= xpForNext(level)) into -= xpForNext(level++)
  return { level, into, next: xpForNext(level) }
}
