import { defineCommand, slash, required } from '@/bot/command'
import { hidden } from '@/bot/helpers/replies'
import { flames } from './text'

export default defineCommand({
  category: 'Fun',
  help: 'Plays FLAMES on two usernames to see if they are friends, lovers, enemies or something else.',
  data: slash('match', 'FLAMES matching based on user names')
    .addUserOption(required('user', 'User'))
    .addUserOption(required('match', 'User to match with')),

  async execute(ctx) {
    const user = ctx.options.getUser('user', true)
    const match = ctx.options.getUser('match', true)
    await ctx.reply(hidden('Matching users 🔍...'))
    const a = user.displayName.replace(/[^\p{L}]/gu, '')
    const b = match.displayName.replace(/[^\p{L}]/gu, '')
    await ctx.followUp(`${a} + ${b}: ${flames(a, b)}`)
  },
})
