import { defineCommand, slash, named } from '@/bot/command'
import { playBet } from '@/systems/economy/bet'

const flip = () => (Math.random() < 0.5 ? 'Heads' : 'Tails')

export default defineCommand({
  category: 'Tools',
  help: 'Flips a coin. Bet coins on it and a win pays double your bet.',
  data: slash('coinflip', 'Unbiased coinflip')
    .addIntegerOption(named('coins', 'Coins to bet', { min: 1 })),

  execute: (ctx) =>
    playBet(ctx, { roll: flip, plain: (r) => r, won: (r) => `You got ${r}`, lost: (r) => `You rolled ${r}`, pays: 2 }),
})
