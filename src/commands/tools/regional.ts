import { defineCommand, slash, required } from '@/bot/command'

export default defineCommand({
  category: 'Tools',
  help: 'Spells your text out in big regional indicator emoji.',
  data: slash('regional', 'Create regional indicator text')
    .addStringOption(required('text', 'Text to convert')),

  async execute(ctx) {
    const text = ctx.options.getString('text', true)
    const result = text
      .split('')
      .map((char) => {
        if (char === ' ') return '      '
        const lower = char.toLowerCase()
        const pos = lower.charCodeAt(0) - 97
        if (pos >= 0 && pos <= 25) return `:regional_indicator_${lower}: `
        return char
      })
      .join('')
    await ctx.reply(result || '​')
  },
})
