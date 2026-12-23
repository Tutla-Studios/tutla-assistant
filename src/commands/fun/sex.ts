import { defineCommand, slash, required } from '@/bot/command'
import { guessGender } from './scraped'

export default defineCommand({
  category: 'Fun',
  help: "Guesses a user's gender from their name.",
  data: slash('sex', 'Find out the gender/sex of a user').addUserOption(required('user', 'User')),

  async execute(ctx) {
    const user = ctx.options.getUser('user', true)
    await ctx.reply(`${user}'s Gender: ${await guessGender(user.displayName)}`)
    await ctx.followUp('WHAT ARE YOU DOING????!\nhttps://tenor.com/view/freak-freaky-tongue-out-sticking-gif-10627789')
  },
})
