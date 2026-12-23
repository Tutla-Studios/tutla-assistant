import { defineCommand, slash, required } from '@/bot/command'
import { state } from '@/bot/state'

export default defineCommand({
  category: 'Tools',
  help: 'Marks you as away with a status message. Run it again to come back.',
  example: '/afk',
  data: slash('afk', 'Set your afk status')
    .addStringOption(required('status', 'Your afk status')),

  async execute(ctx) {
      const reason: string = ctx.options.getString('status') ?? "No reason specified";
      if (!(ctx.user.id in state.afkUsers)){
          state.afkUsers[ctx.user.id] = reason
          await ctx.reply("You are now afk!")
      } else {
          delete state.afkUsers[ctx.user.id]
          await ctx.reply("You are no longer in afk")
      }
  },
})
