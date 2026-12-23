import { defineCommand, slash, required } from '@/bot/command'
import { fetchBuffer } from '@/bot/helpers/http'
import { file } from '@/bot/helpers/replies'

export default defineCommand({
  category: 'Computing',
  help: 'Makes a QR code from a link or any text.',
  data: slash('qr', 'Generate a QR Code').addStringOption(required('url', 'Text or URL to encode')),

  async execute(ctx) {
    const url = ctx.options.getString('url', true)
    const buf = await fetchBuffer(
      `https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=${encodeURIComponent(url)}`,
    )
    await ctx.reply({ files: [file(buf, 'qr.png')] })
  },
})
