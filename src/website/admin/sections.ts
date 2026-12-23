import { AdminLevel } from '@/lib/account/admin-levels'

/** Parts of the admin panel, and the level each needs. */
export const ADMIN_TABS = {
  overview: AdminLevel.Premium,
  users: AdminLevel.Premium,
  servers: AdminLevel.Admin,
  changelog: AdminLevel.Owner,
  logs: AdminLevel.Owner,
} as const

export type AdminTab = keyof typeof ADMIN_TABS

export const isAdminTab = (tab: unknown): tab is AdminTab => typeof tab === 'string' && Object.hasOwn(ADMIN_TABS, tab)
