/**
 * Premium for a server. An administrator with premium activates it, and the premium modules are on
 * for as long as that account still has premium and still manages the server. Nothing is deleted when
 * it stops: the modules pause until someone activates it again.
 */
import type { Guild } from 'discord.js'
import { prisma } from '@/lib/database/prisma'
import { cacheDelete, cached } from '@/lib/database/redis'
import { accountForUser, type LinkedAccount } from './account'
import { hasPremium } from './premium'
import { AdminLevel } from './admin-levels'
import { SettingError } from '@/systems/settings/builder'

const TTL = 5 * 60

/**
 * How many servers one account may activate premium for, by plan: Tutla Plus is tier 1 and Pro tier 2.
 * Tutla Assistant Premium on its own, or premium given in the bot, counts as `base`.
 */
export const SERVER_SLOTS = { base: 1, 1: 3, 2: 10 } as const

/** How many servers an account may activate. Infinity for bot admins. */
export function serverSlots(account: LinkedAccount): number {
  if (account.permissionLevel >= AdminLevel.Admin) return Infinity
  return SERVER_SLOTS[account.premiumTier as 1 | 2] ?? (account.premiumTier > 2 ? SERVER_SLOTS[2] : SERVER_SLOTS.base)
}

export interface SlotUsage {
  used: number
  /** Null for no limit. */
  total: number | null
  /** The other servers they activated, so they can deactivate one. */
  guildIds: string[]
}

export async function slotUsage(account: LinkedAccount): Promise<SlotUsage> {
  const rows = await prisma.serverPremium.findMany({ where: { accountId: account.id }, select: { guildId: true } })
  const total = serverSlots(account)
  return { used: rows.length, total: Number.isFinite(total) ? total : null, guildIds: rows.map((r) => r.guildId) }
}

export interface ServerPremiumState {
  /** The premium modules are on. */
  active: boolean
  /** Who activated it, also when it has paused. Null when nobody has. */
  activatedBy: { id: string; username: string; name: string; avatarUrl: string | null } | null
  activatedAt: string | null
  /** Why it paused, when it was activated but isn't active. */
  paused: 'no-premium' | 'not-admin' | null
}

const key = (guildId: string) => `premium:server:${guildId}`

/**
 * Whether a server's premium is on. `manages` says whether an account manages the server; it is passed
 * in because the server's access rules live in src/lib/discord/servers.ts, which uses this file.
 */
export function serverPremium(guild: Guild, manages: (account: LinkedAccount) => Promise<boolean>): Promise<ServerPremiumState> {
  return cached(key(guild.id), TTL, async () => {
    const row = await prisma.serverPremium.findUnique({
      where: { guildId: guild.id },
      include: { account: { select: { id: true, username: true, name: true, avatarUrl: true } } },
    })
    if (!row) return { active: false, activatedBy: null, activatedAt: null, paused: null }
    const base = { activatedBy: row.account, activatedAt: row.activatedAt.toISOString() }
    // Falls back to what is stored when the account site is down.
    const { account } = await accountForUser(row.accountId)
    if (!account || !(await hasPremium(account))) return { ...base, active: false, paused: 'no-premium' }
    if (!(await manages(account))) return { ...base, active: false, paused: 'not-admin' }
    return { ...base, active: true, paused: null }
  })
}

/** Turn premium on for a server. Whoever activates it has to have premium and manage the server. */
export async function activateServerPremium(guildId: string, account: LinkedAccount): Promise<void> {
  if (!(await hasPremium(account))) throw new SettingError('You need Tutla Premium to activate it for a server.')
  const usage = await slotUsage(account)
  if (usage.total !== null && !usage.guildIds.includes(guildId) && usage.used >= usage.total) {
    throw new SettingError(`Your plan can activate premium for ${usage.total} server${usage.total === 1 ? '' : 's'}, and you are using all of them. Deactivate it on another server first.`)
  }
  await prisma.serverPremium.upsert({
    where: { guildId },
    update: { accountId: account.id, activatedAt: new Date() },
    create: { guildId, accountId: account.id },
  })
  await cacheDelete(key(guildId))
}

export async function deactivateServerPremium(guildId: string): Promise<void> {
  await prisma.serverPremium.deleteMany({ where: { guildId } })
  await cacheDelete(key(guildId))
}

/** Forget the cached state of every server an account activated, when its premium changes. */
export async function forgetServerPremium(accountId: string): Promise<void> {
  const rows = await prisma.serverPremium.findMany({ where: { accountId }, select: { guildId: true } })
  await cacheDelete(...rows.map((r) => key(r.guildId)))
}
