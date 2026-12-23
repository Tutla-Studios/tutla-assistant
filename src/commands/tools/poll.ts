import { defineCommand, slash, required } from '@/bot/command'
import { hidden } from '@/bot/helpers/replies'

const NUMBER_EMOJIS = ['1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣', '6️⃣']

export default defineCommand({
  category: 'Tools',
  help: 'Posts a poll with up to six options that people vote on with reactions.',
  data: slash('poll', 'Create a poll')
    .addStringOption(required('question', 'The poll question'))
    .addStringOption(required('options', 'Options separated by commas (max 6)')),

  async execute(ctx) {
    const question = ctx.options.getString('question', true)
    const raw = ctx.options.getString('options', true)
    const options = raw.split(',').map((o) => o.trim()).filter(Boolean)

    if (options.length > 6) {
      await ctx.reply(hidden('Too many options (Max 6)'))
      return
    }

    await ctx.reply('Creating poll')

    let body = `## Poll 📊\n**Question: ${question}**\n`
    options.forEach((opt, i) => { body += `#${i + 1}: ${opt}\n` })

    const msg = await ctx.followUp(body)
    for (let i = 0; i < options.length; i++) {
      await msg.react(NUMBER_EMOJIS[i])
    }
  },
})
