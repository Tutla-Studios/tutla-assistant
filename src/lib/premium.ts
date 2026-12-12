import type { LinkedAccount } from './account'
import { AdminLevel } from './admin-levels'
import { prisma } from './prisma'

/** Whether somebody on the website has premium. The bot's version, for Discord users, is isPremium in src/bot/utils/checks.ts. */
export async function hasPremium(account: LinkedAccount): Promise<boolean> {
  if (account.premiumTier > 0 || account.permissionLevel >= AdminLevel.Admin) return true
  if (!account.discord) return false
  return !!(await prisma.discordUser.findUnique({ where: { id: account.discord.id }, select: { premium: true } }))?.premium
}
