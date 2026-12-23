import { defineCommand, slash } from '@/bot/command'
import { prisma } from '@/lib/database/prisma'
import { isPremium } from '@/bot/helpers/checks'
import { getAccount } from '@/systems/economy/wallet'
import { randInt } from '@/bot/helpers/random'

const COOLDOWN_MS = 12 * 60 * 60 * 1000
/** What Tutla Premium adds to every /daily. Also shown on the website's Premium page. */
export const PREMIUM_DAILY_XP = 1500
export const PREMIUM_DAILY_COINS = 2000

export default defineCommand({
  category: 'Economy',
  help: 'Claims free coins and XP every 12 hours. Tutla Premium gives a bonus, and there is a 0.01% jackpot.',
  example: '/daily',
  account: true,
  cooldown: 60,
  data: slash('daily', 'Tutla Assistance daily'),

  async execute(ctx) {
    const account = await getAccount(ctx.user.id)
    const now = new Date()

    if (account.lastDaily) {
      const elapsed = now.getTime() - account.lastDaily.getTime()
      if (elapsed < COOLDOWN_MS) {
        const hours = Math.floor((COOLDOWN_MS - elapsed) / 3_600_000)
        await ctx.reply(`You have already claimed your daily, you can claim again in ${hours} hours`)
        return
      }
    }

    let xp = 20 + randInt(1, 2000)
    let coins = 100 + randInt(1, 1000)
    const premium = await isPremium(ctx.user.id)
    if (premium) {
      xp += PREMIUM_DAILY_XP
      coins += PREMIUM_DAILY_COINS
    }
    const jackpot = randInt(1, 10000) === 1 ? 99999 : 0

    await prisma.discordUser.update({
      where: { id: ctx.user.id },
      data: { xp: { increment: xp }, coins: { increment: coins + jackpot }, lastDaily: now },
    })

    let msg = `> **Your daily:**\n> XP: ${xp}\n> Coins: ${coins}`
    if (premium) msg += `\n> Bonus: ${PREMIUM_DAILY_XP} XP & ${PREMIUM_DAILY_COINS} coins for Tutla Premium`
    if (jackpot) msg += '\n:peach: **BY RARE LUCK (0.01% chance) YOU GOT +99999 COINS** :peach:'
    await ctx.reply(msg)
  },
})
