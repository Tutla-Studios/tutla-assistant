import { defineCommand, slash, named } from '@/bot/command'
import { randInt } from '@/bot/helpers/random'
import { playBet } from '@/systems/economy/bet'

export default defineCommand({
  category: 'Tools',
  help: 'Rolls a six-sided die. Bet coins and a matching roll pays four times your bet.',
  data: slash('dice', 'Roll a dice!')
    .addIntegerOption(named('coins', 'Coins to bet', { min: 1 })),

  execute: (ctx) =>
    playBet(ctx, { roll: () => randInt(1, 6), plain: (r) => `Dice Roll: ${r}`, won: (r) => `You rolled ${r}`, lost: (r) => `You rolled ${r}`, pays: 4 }),
})
