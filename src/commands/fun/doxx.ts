import { defineCommand, slash, required } from '@/bot/command'
import { hidden } from '@/bot/helpers/replies'
import { guessGender } from './scraped'

export default defineCommand({
  category: 'Fun',
  help: 'Posts joke "personal info" that is true of everyone. Nothing real is revealed.',
  data: slash('doxx', 'Doxx a user with fun facts').addUserOption(required('user', 'User')),

  async execute(ctx) {
    const user = ctx.options.getUser('user', true)
    await ctx.reply(hidden('Finding more about user 🔍...'))
    const gender = await guessGender(user.displayName)
    await ctx.followUp(
      `More about ${user}:\n- Age: ||Above 0||\n- Location: ||Milkyway Galaxy, Earth||\n- Gender: ||${gender}||\n` +
        `- email: ||hosted by sum email service like gmail or sum||\n- Skin Color: ||black, yellow, white, or brown||`,
    )
  },
})
