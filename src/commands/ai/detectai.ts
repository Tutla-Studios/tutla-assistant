import {
    ModalBuilder,
    TextInputBuilder,
    TextInputStyle
} from 'discord.js'
import { defineCommand, slash } from '@/bot/command'
import { rapidApi } from '@/bot/helpers/http'
import { row } from '@/bot/helpers/replies'

export default defineCommand({
  category: 'AI',
  help: 'Opens a box to paste text into, then tells you whether it looks AI-written.',
  account: true,
  data: slash('detectai', 'Detect AI'),

  async execute(ctx) {
    const modalId = `detectai:${ctx.id}`
    const modal = new ModalBuilder()
      .setCustomId(modalId)
      .setTitle('Detect AI')
      .addComponents(
        row(
          new TextInputBuilder()
            .setCustomId('prompt')
            .setLabel('PROMPT')
            .setStyle(TextInputStyle.Paragraph)
            .setPlaceholder('Give the "AI" or not so AI prompt here')
            .setRequired(true)
            .setMaxLength(500),
        ),
      )

    await ctx.showModal(modal)
    const submit = await ctx
      .awaitModalSubmit({ filter: (i) => i.customId === modalId, time: 300_000 })
      .catch(() => null)
    if (!submit) return

    const doc = submit.fields.getTextInputValue('prompt')
    await submit.reply('Detecting')
    try {
      const result = await rapidApi(
        'https://chatgpt-detector-ai-checker.p.rapidapi.com/v2/predict/text',
        'chatgpt-detector-ai-checker.p.rapidapi.com',
        { body: { document: doc, writing_stats_required: true, interpretability_required: false } },
      )
      const isAi = result?.documents?.[0]?.predicted_class === 'ai'
      await submit.followUp(`${isAi ? 'AI Detected' : 'No AI Detected'}\n-# ${doc}`)
    } catch (err) {
      console.error('AI detector failed:', err)
      await submit.editReply("The AI detector isn't available right now.")
    }
  },
})
