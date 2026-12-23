import { defineCommand, slash, named, required } from '@/bot/command'
import { clip } from '@/bot/helpers/text'

export default defineCommand({
  category: 'Computing',
  help: 'Encodes text to Base64, or decodes it back.',
  data: slash('base64', 'Base64 Encode/Decode')
    .addStringOption(required('text', 'Text to encode/decode'))
    .addBooleanOption(named('decode', 'Decode instead of encode')),

  async execute(ctx) {
    const text = ctx.options.getString('text', true)
    if (ctx.options.getBoolean('decode')) {
      const clean = text.trim()
      if (!/^[A-Za-z0-9+/_-]*={0,2}$/.test(clean)) {
        await ctx.reply('Invalid base64 encoding.')
        return
      }
      await ctx.reply(clip(`Base64 Decoded: \`${Buffer.from(clean, 'base64').toString('utf8')}\``))
    } else {
      await ctx.reply(clip(`Base64 Encoded: \`${Buffer.from(text, 'utf8').toString('base64')}\``))
    }
  },
})
