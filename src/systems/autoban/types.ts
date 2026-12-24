/** What the autoban system (join guard) stores. Also used in the browser, so nothing here may import the bot. */

export type AutoBanAction = 'ban' | 'kick' | 'timeout' | 'warn' | 'none'

/** Kinds of names programs make. */
export type NamePattern = 'underscore' | 'digits' | 'numbers' | 'dot'
export const NAME_PATTERNS: Record<NamePattern, { label: string; regex: RegExp }> = {
  underscore: { label: 'Ends with _ and 3 or more digits (User_043)', regex: /_\d{3,}$/ },
  digits: { label: 'Ends with 3 or more digits (User284)', regex: /\D\d{3,}$/ },
  numbers: { label: 'Only digits (29047473)', regex: /^\d+$/ },
  dot: { label: 'Ends with a dot and 3 or more digits (Hello.273)', regex: /\.\d{3,}$/ },
}

export interface AutoBanConfig {
  enabled: boolean
  action: AutoBanAction
  minAgeDays: number
  /** With minAgeDays, a range: accounts at least this old don't count. 0: no upper end. */
  maxAgeDays: number
  noAvatar: boolean
  randomName: boolean
  words: string[]
  regex: string | null
  /** Days ("2025-06-07") of known spam waves. */
  createdOn: string[]
  namePatterns: NamePattern[]
  /** Server tags in names. Case sensitive. */
  tags: string[]
  unverifiedBots: boolean
  needed: number
  channelId: string | null
  roleId: string | null
  dm: string
  makeCase: boolean
}

export const NO_AUTOBAN: AutoBanConfig = {
  enabled: false, action: 'ban', minAgeDays: 7, maxAgeDays: 0, noAvatar: true, randomName: true, words: [], regex: null,
  createdOn: [], namePatterns: [], tags: [], unverifiedBots: false, needed: 2, channelId: null, roleId: null, dm: '', makeCase: true,
}

/** How many signs are looked at. Names count once, however they are checked. Unverified bots are apart: bots have no other signs. */
export const signCount = (c: AutoBanConfig) =>
  Number(c.minAgeDays > 0) + Number(c.noAvatar) + Number(c.randomName || c.namePatterns.length > 0) + Number(c.words.length > 0 || !!c.regex) + Number(c.createdOn.length > 0) + Number(c.tags.length > 0)
