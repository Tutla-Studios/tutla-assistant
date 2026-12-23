import { defineCommand, slash, required } from '@/bot/command'
import { evaluate } from './math'

export default defineCommand({
  category: 'Computing',
  help: 'Works out a maths expression. Supports brackets, powers, pi, e and functions such as sqrt, sin and log.',
  data: slash('calculate', 'Meth').addStringOption(required('question', 'e.g. (2+3)*4^2')),

  async execute(ctx) {
    const question = ctx.options.getString('question', true)
    try {
      const answer = evaluate(question)
      if (!Number.isFinite(answer)) throw new Error('not finite')
      await ctx.reply(`Answer: \`${answer}\``)
    } catch {
      await ctx.reply('Invalid Numbers')
    }
  },
})
