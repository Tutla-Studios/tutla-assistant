import { defineCommand, slash, required } from '@/bot/command'
import { hidden } from '@/bot/helpers/replies'

export default defineCommand({
  category: 'Tools',
  help: 'Turns a custom emoji into a link you can paste anywhere on Discord.',
  data: slash('emoji', 'Use an emoji anywhere')
    .addStringOption(required('emoji', 'The custom emoji (e.g. <:name:id>)')),

  async execute(ctx) {
    const emoji = ctx.options.getString('emoji', true)
    const emojiId = emoji.split(':').pop()?.replace('>', '')
    if (!emojiId || !/^\d+$/.test(emojiId)) {
      await ctx.reply(hidden('Invalid emoji format. Use a custom emoji like `<:name:id>`'))
      return
    }
    const emojiUrl = `https://cdn.discordapp.com/emojis/${emojiId}.png`
    await ctx.reply(`Copy the text below and send it (ANYWHERE ON DISCORD) to use it as an emoji: \`\`\`[.](${emojiUrl})\`\`\``)
  },
})
