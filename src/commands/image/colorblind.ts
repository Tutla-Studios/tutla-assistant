import sharp from 'sharp'
import { defineCommand, slash, required, named } from '@/bot/command'
import { readImage } from '@/bot/helpers/images'
import { file } from '@/bot/helpers/replies'

/** Output channel order per level, as indices into [R, G, B] (matches the original PIL Image.merge calls). */
const PERMUTATIONS: [number, number, number][] = [
  [0, 1, 2],
  [0, 2, 1],
  [2, 0, 1],
  [2, 1, 0],
  [1, 2, 0],
  [1, 0, 2],
]

export default defineCommand({
  category: 'Image',
  help: "Swaps an image's colour channels for a colourblind-style effect.",
  data: slash('colorblind', 'See in colorblind (CC)')
    .addAttachmentOption(required('image', 'Image'))
    .addIntegerOption(named('level', 'Channel swap level 0-5 (default 1)', { min: 0, max: 5 })),

  async execute(ctx) {
    const attachment = ctx.options.getAttachment('image', true)
    const level = ctx.options.getInteger('level') ?? 1
    await ctx.deferReply()

    const perm = PERMUTATIONS[level]
    const matrix = perm.map((src) => [0, 1, 2].map((c) => (c === src ? 1 : 0))) as [
      [number, number, number],
      [number, number, number],
      [number, number, number],
    ]
    const out = await sharp(await readImage(attachment)).recomb(matrix).png().toBuffer()
    await ctx.followUp({ files: [file(out, 'output.png')] })
  },
})
