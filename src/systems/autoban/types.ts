/** What the autoban system stores. Also used in the browser, so nothing here may import the bot. */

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
