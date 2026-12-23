import type { LinkedAccount } from './account'
import { AdminLevel } from './admin-levels'
import { prisma } from '@/lib/database/prisma'

/** The shop entitlement that gives Tutla Assistant Premium on its own, without a Tutla plan. */
export const ASSISTANT_PREMIUM_ENTITLEMENT = process.env.ASSISTANT_PREMIUM_ENTITLEMENT || 'assistant_premium'

/**
 * Whether a Tutla account gives premium: any Tutla plan (Plus or Pro), Tutla Assistant Premium bought
 * in the shop, or staff.
 */
export function accountHasPremium(account: LinkedAccount): boolean {
  return (
    account.premiumTier > 0 ||
    account.permissionLevel >= AdminLevel.Admin ||
    // Accounts cached before entitlements existed have none.
    (account.entitlements ?? []).includes(ASSISTANT_PREMIUM_ENTITLEMENT)
  )
}

/** Whether somebody on the website has premium. The bot's version, for Discord users, is isPremium in src/bot/helpers/checks.ts. */
export async function hasPremium(account: LinkedAccount): Promise<boolean> {
  if (accountHasPremium(account)) return true
  if (!account.discord) return false
  return !!(await prisma.discordUser.findUnique({ where: { id: account.discord.id }, select: { premium: true } }))?.premium
}
