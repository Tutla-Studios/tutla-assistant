import { defineCommand, slash, required } from '@/bot/command'
import { hidden } from '@/bot/helpers/replies'

export default defineCommand({
  category: 'Tools',
  help: 'Sends a user a direct message from the bot.',
  premium: true,
  data: slash('dm', 'DM a user')
    .addUserOption(required('user', 'User to DM'))
    .addStringOption(required('text', 'Message')),

  async execute(ctx) {
    const user = ctx.options.getUser('user', true)
    try {
      await user.send(ctx.options.getString('text', true))
      await ctx.reply(hidden('Sent!'))
    } catch {
      await ctx.reply(hidden("Couldn't DM that user (they may have DMs closed)."))
    }
  },
})
