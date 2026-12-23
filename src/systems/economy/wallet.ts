import type { ChatInputCommandInteraction, User } from 'discord.js'
import { CommandError } from '@/bot/helpers/errors'
import { prisma } from '@/lib/database/prisma'

/** Fetch a user's bot profile, creating it on first use. */
export function getAccount(userId: string) {
  return prisma.discordUser.upsert({ where: { id: userId }, update: {}, create: { id: userId } })
}

export function addCoins(userId: string, amount: number) {
  return prisma.discordUser.upsert({
    where: { id: userId },
    update: { coins: { increment: amount } },
    create: { id: userId, coins: amount },
  })
}

export async function hasCoins(userId: string, amount: number): Promise<boolean> {
  const account = await getAccount(userId)
  return account.coins >= amount
}

/** The "user" option, who has to be a person other than the one who runs the command. */
export function otherUser(ctx: ChatInputCommandInteraction, what: string): User {
  const user = ctx.options.getUser('user', true)
  if (user.id === ctx.user.id || user.bot) throw new CommandError(`You can't ${what} that user.`)
  return user
}
