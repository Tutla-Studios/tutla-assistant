import path from 'node:path'
import sharp from 'sharp'
import { defineCommand, slash, required } from '@/bot/command'
import { ASSETS_DIR, readImage } from '@/bot/helpers/images'
import { file, hidden } from '@/bot/helpers/replies'

export default defineCommand({
  category: 'Image',
  help: 'Puts a speech bubble on top of an image and returns it as a GIF.',
  data: slash('bubble', 'Add a bubble to image').addAttachmentOption(required('image', 'Image')),

  async execute(ctx) {
    const attachment = ctx.options.getAttachment('image', true)
    await ctx.reply(hidden('Editing Image....'))

    const input = sharp(await readImage(attachment)).ensureAlpha()
    const { width, height } = await input.metadata()
    if (!width || !height) throw new Error('Could not read image size')

    const bubble = await sharp(path.join(ASSETS_DIR, 'bubble.png'))
      .resize(width, Math.max(1, Math.floor(height / 4)), { fit: 'fill' })
      .toBuffer()

    const withBubble = await input.composite([{ input: bubble, top: 0, left: 0 }]).png().toBuffer()
    const out = await sharp(withBubble)
      .resize(Math.floor(width * 1.5), height, { fit: 'fill' })
      .gif()
      .toBuffer()

    await ctx.followUp({ files: [file(out, 'bubble.gif')] })
  },
})
