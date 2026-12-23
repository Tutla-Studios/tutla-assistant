import { defineCommand, slash } from '@/bot/command'
import { wait } from '@/bot/helpers/timing'

export default defineCommand({
  category: 'Fun',
  help: 'Pretends to nuke the server. Nothing actually happens.',
  skipChecks: true,
  data: slash('nuke', 'Nuke the server'),

  async execute(ctx) {
    await ctx.reply('Imma go nuke this sh1t. (contact num for ultimate nuking service: `6942014696969`)')
    await wait(2000)
    await ctx.followUp('Nuking server....')
  },
})
