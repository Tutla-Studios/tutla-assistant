import type { ChatInputCommandInteraction } from 'discord.js'
import { addCoins, getAccount, takeCoins } from './wallet'

interface Bet<T> {
  roll: () => T
  /** The reply without a bet. */
  plain: (roll: T) => string
  /** What was rolled, when it was won or lost. */
  won: (roll: T) => string
  lost: (roll: T) => string
  /** What a win pays, times the bet. */
  pays: number
}

/** Roll once for the user and once for the bot. The same outcome wins. For commands with an optional "coins" option. */
export async function playBet<T>(ctx: ChatInputCommandInteraction, { roll, plain, won, lost, pays }: Bet<T>): Promise<void> {
  const coins = ctx.options.getInteger('coins')
  if (coins === null) return void (await ctx.reply(plain(roll())))
  // The bet is taken first, and comes back with a win.
  await getAccount(ctx.user.id)
  if (!(await takeCoins(ctx.user.id, coins))) return void (await ctx.reply(`You do not have ${coins} coins to bet`))

  const result = roll()
  if (result === roll()) {
    await addCoins(ctx.user.id, coins + coins * pays)
    await ctx.reply(`${won(result)} and won ${coins * pays}`)
  } else {
    await ctx.reply(`${lost(result)} and lost it all :(`)
  }
}
