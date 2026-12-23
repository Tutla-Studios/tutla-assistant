import type { ChatInputCommandInteraction, User } from 'discord.js'
import { CommandError } from '@/bot/helpers/errors'
import { prisma } from '@/lib/database/prisma'

/** Fetch a user's bot profile, creating it on first use. */
export function getAccount(userId: string) {
  return prisma.discordUser.upsert({ where: { id: userId }, update: {}, create: { id: userId } })
}

export function addCoins(userId: string, amount: number, db: Pick<typeof prisma, 'discordUser'> = prisma) {
  return db.discordUser.upsert({
    where: { id: userId },
    update: { coins: { increment: amount } },
    create: { id: userId, coins: amount },
  })
}

/** Take coins from a user, unless they have too few. Checks and takes in one step, so doing it several times at once can't go below zero. */
export async function takeCoins(userId: string, amount: number, db: Pick<typeof prisma, 'discordUser'> = prisma): Promise<boolean> {
  const { count } = await db.discordUser.updateMany({ where: { id: userId, coins: { gte: amount } }, data: { coins: { decrement: amount } } })
  return count > 0
}

/** Move coins to another user. False, and nothing happens, when the first has too few. */
export const moveCoins = (from: string, to: string, amount: number): Promise<boolean> =>
  prisma.$transaction(async (tx) => {
    if (!(await takeCoins(from, amount, tx))) return false
    await addCoins(to, amount, tx)
    return true
  })

/** The "user" option, who has to be a person other than the one who runs the command. */
export function otherUser(ctx: ChatInputCommandInteraction, what: string): User {
  const user = ctx.options.getUser('user', true)
  if (user.id === ctx.user.id || user.bot) throw new CommandError(`You can't ${what} that user.`)
  return user
}
