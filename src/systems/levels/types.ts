/** What the levels system stores. Also used in the browser, so nothing here may import the bot. */
import { type MessageSpec, textMessage } from '@/lib/messages/message-spec'

export const NO_LEVELS: LevelsConfig = {
  enabled: false, minXp: 15, maxXp: 25, cooldown: 60, voiceXp: 0, announce: 'same', channelId: null,
  message: textMessage('GG ${user.mention}, you are now level **${level}**!'),
  rewards: [], stack: true, ignoredChannels: [], ignoredRoles: [], boosts: [],
}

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
