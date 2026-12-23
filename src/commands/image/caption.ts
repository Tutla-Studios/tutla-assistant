import { createCanvas, loadImage, GlobalFonts, type SKRSContext2D } from '@napi-rs/canvas'
import { defineCommand, slash, required } from '@/bot/command'
import { fontPath, readImage } from '@/bot/helpers/images'
import { file } from '@/bot/helpers/replies'

// The classic meme caption: heavy condensed text, centred on a white band above the image.
// Sizes are fractions of the font size, which follows the image width.
const FONT_FAMILY = 'TutlaCaption'
const SIZE = 0.1 // font size, as a share of the image width
const MIN_SIZE = 16 // px, so captions on small images stay readable
const WRAP = 0.92 // lines wrap at this share of the image width
const LINE_HEIGHT = 1.1 // baseline to baseline
const PAD = 0.45 // white above the tallest letters and below the lowest ones
let fontRegistered = false

/** Break text into lines no wider than max, splitting words that are too long on their own. */
function wrap(g: SKRSContext2D, text: string, max: number): string[] {
  const width = (s: string) => g.measureText(s).width
  return text.split('\n').flatMap((paragraph) => {
    const lines: string[] = []
    let current = ''
    for (let word of paragraph.split(/\s+/).filter(Boolean)) {
      const next = current ? `${current} ${word}` : word
      if (width(next) <= max) {
        current = next
        continue
      }
      if (current) lines.push(current)
      current = ''
      while (width(word) > max && word.length > 1) {
        let cut = word.length - 1
        while (cut > 1 && width(word.slice(0, cut)) > max) cut--
        lines.push(word.slice(0, cut))
        word = word.slice(cut)
      }
      current = word
    }
    return [...lines, current]
  })
}

export default defineCommand({
  category: 'Image',
  help: 'Adds a meme caption to an image.',
  example: '/caption',
  data: slash('caption', 'Add caption to an image')
    .addAttachmentOption(required('image', 'Image to caption'))
    .addStringOption((o) => o.setName('text').setDescription('Caption text').setRequired(true).setMaxLength(500)),

  async execute(ctx) {
    const attachment = ctx.options.getAttachment('image', true)
    const caption = ctx.options.getString('text', true)
    await ctx.deferReply()

    if (!fontRegistered) {
      GlobalFonts.registerFromPath(fontPath('caption'), FONT_FAMILY)
      fontRegistered = true
    }

    const image = await loadImage(await readImage(attachment))
    const size = Math.max(MIN_SIZE, Math.round(image.width * SIZE))
    const font = `${size}px ${FONT_FAMILY}`

    const ruler = createCanvas(1, 1).getContext('2d')
    ruler.font = font
    const lines = wrap(ruler, caption, image.width * WRAP)
    // Use the font's own tall and low letters, so the band doesn't change height with the words.
    const m = ruler.measureText('Hdly')
    const ascent = m.actualBoundingBoxAscent
    const descent = m.actualBoundingBoxDescent
    const pad = Math.round(size * PAD)
    const step = size * LINE_HEIGHT
    const box = Math.round(pad * 2 + ascent + descent + step * (lines.length - 1))

    const canvas = createCanvas(image.width, image.height + box)
    const g = canvas.getContext('2d')
    g.fillStyle = '#ffffff'
    g.fillRect(0, 0, canvas.width, box)

    g.font = font
    g.fillStyle = '#000000'
    g.textAlign = 'center'
    g.textBaseline = 'alphabetic'
    lines.forEach((line, i) => g.fillText(line, canvas.width / 2, pad + ascent + step * i))

    g.drawImage(image, 0, box)

    const out = await canvas.encode('png')
    await ctx.followUp({ files: [file(out, 'image_with_caption.png')] })
  },
})
