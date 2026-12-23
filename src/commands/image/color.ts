import sharp from 'sharp'
import { defineCommand, slash, named, required } from '@/bot/command'
import { parseHex, toHex } from '@/bot/helpers/images'
import { file } from '@/bot/helpers/replies'

function solid(r: number, g: number, b: number) {
  return sharp({ create: { width: 200, height: 100, channels: 3, background: { r, g, b } } }).png().toBuffer()
}

export default defineCommand({
  category: 'Image',
  help: 'Generates a solid colour, or a gradient between two colours.',
  data: slash('color', 'Generate a color/gradient')
    .addStringOption(required('hex_1', 'Color (e.g. #ff8800)'))
    .addStringOption(named('hex_2', 'Second color → horizontal gradient'))
    .addIntegerOption(named('r', 'Red (0-255), use with g and b', { min: 0, max: 255 }))
    .addIntegerOption(named('g', 'Green (0-255)', { min: 0, max: 255 }))
    .addIntegerOption(named('b', 'Blue (0-255)', { min: 0, max: 255 }))
    .addIntegerOption(named('length', 'Gradient width (default 512)', { min: 2, max: 2048 })),

  async execute(ctx) {
    const hex1 = ctx.options.getString('hex_1', true)
    const hex2 = ctx.options.getString('hex_2')
    const r = ctx.options.getInteger('r')
    const g = ctx.options.getInteger('g')
    const b = ctx.options.getInteger('b')

    if (hex2) {
      const c1 = parseHex(hex1)
      const c2 = parseHex(hex2)
      const width = ctx.options.getInteger('length') ?? 512
      const height = 512
      const raw = Buffer.alloc(width * height * 3)
      for (let x = 0; x < width; x++) {
        const pr = c1.r + Math.floor(((c2.r - c1.r) * x) / width)
        const pg = c1.g + Math.floor(((c2.g - c1.g) * x) / width)
        const pb = c1.b + Math.floor(((c2.b - c1.b) * x) / width)
        for (let y = 0; y < height; y++) {
          const i = (y * width + x) * 3
          raw[i] = pr
          raw[i + 1] = pg
          raw[i + 2] = pb
        }
      }
      const out = await sharp(raw, { raw: { width, height, channels: 3 } }).png().toBuffer()
      await ctx.reply({ files: [file(out, 'gradient.png')] })
      return
    }

    if (r !== null && g !== null && b !== null) {
      await ctx.reply({ content: toHex(r, g, b), files: [file(await solid(r, g, b), 'rgb_color.png')] })
      return
    }

    const c = parseHex(hex1)
    await ctx.reply({
      content: `IN RGB: ${c.r}, ${c.g}, ${c.b}`,
      files: [file(await solid(c.r, c.g, c.b), 'hex_color.png')],
    })
  },
})
