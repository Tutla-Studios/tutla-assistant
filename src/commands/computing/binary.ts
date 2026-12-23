import { defineCommand, slash, named, required } from '@/bot/command'
import { clip } from '@/bot/helpers/text'

export default defineCommand({
  category: 'Computing',
  help: 'Encodes text to binary, or decodes it back.',
  data: slash('binary', 'Binary Encode/Decode')
    .addStringOption(required('text', 'Text to encode/decode'))
    .addBooleanOption(named('decode', 'Decode instead of encode')),

  async execute(ctx) {
    const text = ctx.options.getString('text', true)
    if (ctx.options.getBoolean('decode')) {
      const bytes = text.trim().split(/\s+/)
      if (!bytes.every((b) => /^[01]+$/.test(b))) {
        await ctx.reply('Invalid binary.')
        return
      }
      await ctx.reply(clip(bytes.map((b) => String.fromCodePoint(parseInt(b, 2))).join('')))
    } else {
      await ctx.reply(clip([...text].map((c) => c.codePointAt(0)!.toString(2).padStart(8, '0')).join(' ')))
    }
  },
})
