import { defineCommand, slash, required } from '@/bot/command'
import { getAccount, moveCoins, otherUser } from '@/systems/economy/wallet'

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

    await getAccount(ctx.user.id)
    if (!(await moveCoins(ctx.user.id, user.id, cash))) {
      await ctx.reply("You don't have enough money to give!")
      return
    }
    await ctx.reply(`Successfully paid ${user} ${cash}!`)
  },
})
