/** What staff may do in a server. Also used in the browser. Each staff role has some of these. */
export const STAFF_PERMISSIONS = {
  warn: 'Warn members',
  mute: 'Time out members',
  kick: 'Kick members',
  ban: 'Ban members',
  pardon: 'Pardon cases',
  extend: 'Change the length of cases',
  editReason: 'Edit the reason of cases',
  viewCases: 'See every case, not only their own',
  note: 'Add notes to members and cases',
  lock: 'Lock channels and set slowmode',
  reports: 'Handle reports of members',
  mass: 'Punish many members at once',
  viewStaff: "See other staff's stats",
  support: 'Send support messages',
  manageSupport: 'Add and change support messages',
  musicBlacklist: 'Block members from the music player',
  approvePromotions: 'Approve promotions and demotions',
} as const

export type StaffPermission = keyof typeof STAFF_PERMISSIONS

export const ALL_STAFF_PERMISSIONS = Object.keys(STAFF_PERMISSIONS) as StaffPermission[]

export const isStaffPermission = (x: unknown): x is StaffPermission => typeof x === 'string' && Object.hasOwn(STAFF_PERMISSIONS, x)

/** The known permissions in a stored list, without the ones that were removed since. */
export const staffPermissions = (raw: unknown): StaffPermission[] => (Array.isArray(raw) ? [...new Set(raw.filter(isStaffPermission))] : [])
