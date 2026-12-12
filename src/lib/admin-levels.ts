/**
 * What staff may do in the bot and the admin panel, by the permission level of their Tutla account.
 * Levels are set on the account site. Also used in the browser.
 */
export enum AdminLevel {
  User = 0,
  /** Give and take away premium. The lowest level that can open the panel. */
  Premium = 10,
  /** Counts as premium, and can't be banned from the bot. */
  Admin = 20,
  /** Ban people from the bot. */
  Moderator = 30,
  /** Logs, release notes, and the data of users. */
  Owner = 40,
  /** Everything, including restarting the bot. */
  Root = 95,
}

/** What staff can change about a user, and the level each needs. */
export const EDITABLE = {
  premium: AdminLevel.Premium,
  banned: AdminLevel.Moderator,
  coins: AdminLevel.Owner,
  xp: AdminLevel.Owner,
} as const

export type EditableField = keyof typeof EDITABLE
