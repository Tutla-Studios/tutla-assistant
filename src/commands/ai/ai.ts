import { defineCommand, slash, required } from '@/bot/command'
import { ai } from '@/bot/helpers/ai'

export default defineCommand({
  category: 'AI',
  help: 'Asks the AI a question and posts its reply.',
  premium: true,
  data: slash('ai', 'Generate an AI Response').addStringOption(required('prompt', 'Your prompt')),

  async execute(ctx) {
    const prompt = ctx.options.getString('prompt', true)
    await ctx.reply('Generating please wait')
    const resp = await ai(prompt + '\n respond in less than 2000 characters')
    if (!resp.trim()) {
      await ctx.editReply('The AI returned an empty response.')
      return
    }
    if (resp.length >= 2000) {
      await ctx.editReply('Response is too big to send')
      return
    }
    await ctx.editReply(resp)
  },
})
