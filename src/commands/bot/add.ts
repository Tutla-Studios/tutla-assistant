import { defineCommand, slash } from '@/bot/command'
import { buildAddBotRow } from './help'

export default defineCommand({
  category: 'Bot',
  help: 'Gives you the links to add the bot to your account or server.',
  skipChecks: true,
  data: slash('add', 'Add the bot'),

  async execute(ctx) {
    await ctx.reply({
      content: 'Use me and get to use cool tools, fun commands, music playing, economy, and more!',
      components: [buildAddBotRow()],
    })
  },
})
