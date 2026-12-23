import { defineCommand, slash, required } from '@/bot/command'
import { prisma } from '@/lib/database/prisma'
import { getAccount, otherUser } from '@/systems/economy/wallet'

export default defineCommand({
  category: 'Economy',
  help: 'Sends some of your coins to another user.',
  account: true,
  data: slash('pay', 'Pay a user in cash')
    .addUserOption(required('user', 'User to pay'))
    .addIntegerOption(required('cash', 'Amount to pay', { min: 1 })),

  async execute(ctx) {
    const user = otherUser(ctx, 'pay')
    const cash = ctx.options.getInteger('cash', true)

    const me = await getAccount(ctx.user.id)
    if (me.coins < cash) {
      await ctx.reply("You don't have enough money to give!")
      return
    }

    await prisma.$transaction([
      prisma.discordUser.update({ where: { id: ctx.user.id }, data: { coins: { decrement: cash } } }),
      prisma.discordUser.upsert({
        where: { id: user.id },
        update: { coins: { increment: cash } },
        create: { id: user.id, coins: cash },
      }),
    ])
    await ctx.reply(`Successfully paid ${user} ${cash}!`)
  },
})
