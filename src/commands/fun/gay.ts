import { defineCommand, slash, required } from '@/bot/command'

export default defineCommand({
  category: 'Fun',
  help: 'Gives a user a joke rating.',
  data: slash('gay', 'Find out how gay a user is').addUserOption(required('user', 'User')),

  async execute(ctx) {
    const user = ctx.options.getUser('user', true)
    const score = [...user.username].reduce((sum, c) => sum + c.codePointAt(0)!, 0) % 101
    await ctx.reply(`${user.username} is ${score}% gay`)
  },
})
