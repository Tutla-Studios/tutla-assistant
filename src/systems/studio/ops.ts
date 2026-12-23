/**
 * Every image operation. One entry here is a `/studio <section> <name>` command, and a button in the
 * menu under an edited image (with a modal, if it takes values).
 */
import path from 'node:path'
import sharp, { type Sharp } from 'sharp'
import { createCanvas, loadImage, GlobalFonts, type SKRSContext2D } from '@napi-rs/canvas'
import type { AttachmentPayload } from 'discord.js'
import { CommandError } from '@/bot/helpers/errors'
import { fetchJson } from '@/bot/helpers/http'
import { ASSETS_DIR, fontPath, toHex } from '@/bot/helpers/images'
import { removeBackground } from './removebg'
import { Args, css, parseColor, place, type Param } from './params'

export const SECTIONS = {
  edit: { label: 'Edit', description: 'Crop, resize, rotate, align and adjust' },
  effect: { label: 'Effects', description: 'Blur, kernel, pixelate and other filters' },
  add: { label: 'Add', description: 'Text, images, shapes, borders and shadows' },
  tool: { label: 'Tools', description: 'Read colours, text and details from the image' },
} as const

export type Section = keyof typeof SECTIONS

/** An edited image, or something said about the image. */
export type Result = { image: Buffer; ext?: string } | { text: string; files?: AttachmentPayload[] }

export interface Op {
  name: string
  section: Section
  /** On the button. */
  label: string
  /** At most 100 characters, Discord's limit for a subcommand description. */
  description: string
  example?: string
  premium?: boolean
  params: Param[]
  run(input: Buffer, args: Args): Promise<Result>
}

// ── helpers ──────────────────────────────────────────────────────────────────

const MAX_SIDE = 8000
const MAX_PIXELS = 40_000_000
const CLEAR = { r: 0, g: 0, b: 0, alpha: 0 }

const open = (input: Buffer) => sharp(input, { limitInputPixels: 80_000_000 })

async function size(input: Buffer): Promise<{ width: number; height: number }> {
  const { width, height } = await open(input).metadata()
  if (!width || !height) throw new CommandError("That image can't be read.")
  return { width, height }
}

/** Refuse sizes that would take too much memory. */
function checkSize(width: number, height: number) {
  if (width < 1 || height < 1) throw new CommandError('That would leave nothing of the image.')
  if (width > MAX_SIDE || height > MAX_SIDE || width * height > MAX_PIXELS) {
    throw new CommandError(`That would be ${width}×${height}, which is too big. The limit is ${MAX_SIDE} pixels a side and ${MAX_PIXELS / 1e6} megapixels.`)
  }
}

const done = async (s: Sharp): Promise<Result> => ({ image: await s.png().toBuffer() })

/** Change colours pixel by pixel (4 bytes each: red, green, blue, alpha). */
async function pixels(input: Buffer, change: (px: Buffer, width: number, height: number) => void): Promise<Result> {
  const { data, info } = await open(input).toColourspace('srgb').ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  change(data, info.width, info.height)
  return done(sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }))
}

/** Filter the colours only: filters would otherwise change how transparent the image is too. */
async function colors(input: Buffer, filter: (s: Sharp) => Sharp): Promise<Result> {
  if (!(await open(input).metadata()).hasAlpha) return done(filter(open(input)))
  const alpha = await open(input).ensureAlpha().extractChannel('alpha').raw().toBuffer({ resolveWithObject: true })
  const rgb = await filter(open(input).removeAlpha()).toColourspace('srgb').removeAlpha().raw().toBuffer({ resolveWithObject: true })
  return done(
    sharp(rgb.data, { raw: rgb.info }).toColourspace('srgb').joinChannel(alpha.data, { raw: { width: alpha.info.width, height: alpha.info.height, channels: 1 } }),
  )
}

/** Apply a filter to part of the image, or all of it when no size was given. */
async function region(input: Buffer, args: Args, filter: (part: Buffer) => Promise<Buffer>): Promise<Result> {
  const { width, height } = await size(input)
  const left = Math.min(args.maybe('x') ?? 0, width - 1)
  const top = Math.min(args.maybe('y') ?? 0, height - 1)
  const w = Math.min(args.maybe('width') ?? width, width - left)
  const h = Math.min(args.maybe('height') ?? height, height - top)
  const flat = await open(input).ensureAlpha().png().toBuffer()
  const part = await filter(await sharp(flat).extract({ left, top, width: w, height: h }).png().toBuffer())
  if (w === width && h === height) return { image: part }
  // Cut the region out first, or a transparent region would show what was there before.
  const hole = { input: { create: { width: w, height: h, channels: 4 as const, background: { r: 0, g: 0, b: 0, alpha: 1 } } }, left, top, blend: 'dest-out' as const }
  const base = await sharp(flat).composite([hole]).png().toBuffer()
  return done(sharp(base).composite([{ input: part, left, top }]))
}

const registered = new Set<string>()
function font(name: string, px: number): string {
  const family = `Tutla_${name}`
  if (!registered.has(name)) {
    GlobalFonts.registerFromPath(fontPath(name), family)
    registered.add(name)
  }
  return `${px}px ${family}`
}

async function canvasOf(input: Buffer, grow: { top?: number; right?: number; bottom?: number; left?: number } = {}) {
  const image = await loadImage(await open(input).png().toBuffer())
  const { top = 0, right = 0, bottom = 0, left = 0 } = grow
  checkSize(image.width + left + right, image.height + top + bottom)
  const canvas = createCanvas(image.width + left + right, image.height + top + bottom)
  return { image, canvas, g: canvas.getContext('2d'), left, top }
}

/** Break lines to fit a width. */
function wrap(g: SKRSContext2D, text: string, max: number): string[] {
  return text.split('\n').flatMap((line) => {
    const lines: string[] = []
    let current = ''
    for (const word of line.split(' ')) {
      const next = current ? `${current} ${word}` : word
      if (current && g.measureText(next).width > max) {
        lines.push(current)
        current = word
      } else current = next
    }
    return [...lines, current]
  })
}

interface TextStyle { font: string; size: number; fill: string; outline?: string; align?: 'left' | 'center' | 'right' }

/** Write wrapped text in a canvas, at a named position or exact pixels. */
function write(g: SKRSContext2D, W: number, H: number, text: string, position: string, style: TextStyle) {
  g.font = font(style.font, style.size)
  g.textBaseline = 'top'
  const margin = Math.round(Math.min(W, H) * 0.03)
  const exact = position.includes(',')
  const lines = wrap(g, text, exact ? W - Math.max(0, Number(position.split(',')[0])) : W - margin * 2)
  const lineHeight = Math.round(style.size * 1.2)
  const width = Math.max(...lines.map((l) => g.measureText(l).width))
  const box = place(position, W, H, width, lineHeight * lines.length, margin)
  const align = exact || position.includes('left') ? 0 : position.includes('right') ? 1 : 0.5
  g.fillStyle = style.fill
  if (style.outline) {
    g.strokeStyle = style.outline
    g.lineWidth = Math.max(2, style.size / 8)
    g.lineJoin = 'round'
  }
  lines.forEach((line, i) => {
    const x = box.left + (width - g.measureText(line).width) * align
    const y = box.top + i * lineHeight
    if (style.outline) g.strokeText(line, x, y)
    g.fillText(line, x, y)
  })
}

const clampByte = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : v)
const luma = (px: Buffer, i: number) => 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]

const AREA: Param[] = [
  { name: 'x', label: 'Left edge of the area (x)', kind: 'number', min: 0, max: MAX_SIDE },
  { name: 'y', label: 'Top edge of the area (y)', kind: 'number', min: 0, max: MAX_SIDE },
  { name: 'width', label: 'Area width (empty = everything)', kind: 'number', min: 1, max: MAX_SIDE },
  { name: 'height', label: 'Area height (empty = everything)', kind: 'number', min: 1, max: MAX_SIDE },
]

const COLORBLIND: Record<string, [[number, number, number], [number, number, number], [number, number, number]]> = {
  'Protanopia (no red)': [[0.567, 0.433, 0], [0.558, 0.442, 0], [0, 0.242, 0.758]],
  'Deuteranopia (no green)': [[0.625, 0.375, 0], [0.7, 0.3, 0], [0, 0.3, 0.7]],
  'Tritanopia (no blue)': [[0.95, 0.05, 0], [0, 0.433, 0.567], [0, 0.475, 0.525]],
  'Achromatopsia (no colour)': [[0.299, 0.587, 0.114], [0.299, 0.587, 0.114], [0.299, 0.587, 0.114]],
}

const FORMATS = ['png', 'jpeg', 'webp', 'gif', 'tiff', 'avif'] as const

// ── operations ───────────────────────────────────────────────────────────────

const edit: Omit<Op, 'section'>[] = [
  {
    name: 'crop', label: 'Crop', description: 'Cut out part of an image',
    params: [
      { name: 'width', label: 'Width', kind: 'number', min: 1, max: MAX_SIDE },
      { name: 'height', label: 'Height', kind: 'number', min: 1, max: MAX_SIDE },
      { name: 'x', label: 'Left edge (empty = centred)', kind: 'number', min: 0, max: MAX_SIDE },
      { name: 'y', label: 'Top edge (empty = centred)', kind: 'number', min: 0, max: MAX_SIDE },
      { name: 'ratio', label: 'Or a shape, like 16:9 or 1:1', kind: 'text', max: 12 },
    ],
    async run(input, args) {
      const { width: W, height: H } = await size(input)
      let w = args.maybe('width')
      let h = args.maybe('height')
      if (args.has('ratio')) {
        const [a, b] = args.str('ratio').split(/[:/x]/).map(Number)
        if (!(a > 0 && b > 0)) throw new CommandError('Write the shape like `16:9`.')
        if (w && !h) h = Math.round((w * b) / a)
        else if (h && !w) w = Math.round((h * a) / b)
        else if (!w) [w, h] = W / H > a / b ? [Math.round((H * a) / b), H] : [W, Math.round((W * b) / a)]
      }
      if (!w && !h) throw new CommandError('Give a width, a height or a shape to crop to.')
      const left = args.maybe('x') ?? Math.max(0, Math.round((W - (w ?? W)) / 2))
      const top = args.maybe('y') ?? Math.max(0, Math.round((H - (h ?? H)) / 2))
      const width = Math.max(1, Math.min(w ?? W, W - left))
      const height = Math.max(1, Math.min(h ?? H, H - top))
      if (left >= W || top >= H) throw new CommandError(`That is outside the image, which is ${W}×${H}.`)
      return done(open(input).extract({ left, top, width, height }))
    },
  },
  {
    name: 'resize', label: 'Resize', description: 'Change the size. With only a width or height, it keeps its shape',
    params: [
      { name: 'width', label: 'Width', kind: 'number', min: 1, max: MAX_SIDE },
      { name: 'height', label: 'Height', kind: 'number', min: 1, max: MAX_SIDE },
      { name: 'fit', label: 'When the shape differs', kind: 'choice', choices: ['Stretch', 'Fit inside', 'Crop to fill'], default: 'Stretch' },
    ],
    async run(input, args) {
      const width = args.maybe('width')
      const height = args.maybe('height')
      if (!width && !height) throw new CommandError('Give a width, a height or both.')
      const now = await size(input)
      checkSize(width ?? Math.round((now.width * height!) / now.height), height ?? Math.round((now.height * width!) / now.width))
      const fit = ({ 'Fit inside': 'inside', 'Crop to fill': 'cover' } as const)[args.str('fit')] ?? 'fill'
      return done(open(input).resize({ width, height, fit: width && height ? fit : undefined }))
    },
  },
  {
    name: 'scale', label: 'Scale', description: 'Make an image bigger or smaller by a percentage',
    params: [{ name: 'percent', label: 'Percent of the current size', kind: 'number', min: 1, max: 1000, required: true, default: 50 }],
    async run(input, args) {
      const { width, height } = await size(input)
      const to = [width, height].map((v) => Math.max(1, Math.round((v * args.num('percent')) / 100)))
      checkSize(to[0], to[1])
      return done(open(input).resize(to[0], to[1], { fit: 'fill' }))
    },
  },
  {
    name: 'rotate', label: 'Rotate', description: 'Turn an image counter-clockwise',
    params: [
      { name: 'degrees', label: 'Degrees counter-clockwise', kind: 'number', min: -360, max: 360, required: true, default: 90 },
      { name: 'canvas', label: 'Canvas', kind: 'choice', choices: ['Grow to fit', 'Keep size'], default: 'Grow to fit' },
      { name: 'background', label: 'Colour behind it', kind: 'color', clear: true, default: 'transparent' },
    ],
    async run(input, args) {
      const { width, height } = await size(input)
      const background = args.color('background')
      const turned = await open(input).ensureAlpha().rotate(-args.num('degrees'), { background }).png().toBuffer({ resolveWithObject: true })
      if (args.str('canvas') !== 'Keep size') return { image: turned.data }
      const big = { w: Math.max(width, turned.info.width), h: Math.max(height, turned.info.height) }
      const sheet = await sharp({ create: { width: big.w, height: big.h, channels: 4, background } })
        .composite([{ input: turned.data, left: Math.floor((big.w - turned.info.width) / 2), top: Math.floor((big.h - turned.info.height) / 2) }])
        .png()
        .toBuffer()
      return done(sharp(sheet).extract({ left: Math.floor((big.w - width) / 2), top: Math.floor((big.h - height) / 2), width, height }))
    },
  },
  {
    name: 'flip', label: 'Flip', description: 'Mirror an image',
    params: [{ name: 'direction', label: 'Direction', kind: 'choice', choices: ['Left to right', 'Upside down'], default: 'Left to right' }],
    run: (input, args) => done(args.str('direction') === 'Upside down' ? open(input).flip() : open(input).flop()),
  },
  {
    name: 'align', label: 'Align', description: 'Move the subject to a side, or put the image on another canvas size',
    params: [
      { name: 'position', label: 'Position', kind: 'position', required: true, default: 'center' },
      { name: 'width', label: 'Canvas width (empty = same)', kind: 'number', min: 1, max: MAX_SIDE },
      { name: 'height', label: 'Canvas height (empty = same)', kind: 'number', min: 1, max: MAX_SIDE },
      { name: 'background', label: 'Canvas colour', kind: 'color', clear: true, default: 'transparent' },
    ],
    async run(input, args) {
      const now = await size(input)
      const W = args.maybe('width') ?? now.width
      const H = args.maybe('height') ?? now.height
      checkSize(W, H)
      // On the same canvas only the subject can move, so drop the empty space around it.
      const same = W === now.width && H === now.height
      const subject = same ? await open(input).ensureAlpha().trim({ threshold: 10 }).png().toBuffer().catch(() => input) : input
      return paste(await blank(W, H, args.color('background')), subject, args.str('position'))
    },
  },
  {
    name: 'trim', label: 'Trim edges', description: 'Cut off the empty or single-colour space around an image',
    params: [{ name: 'tolerance', label: 'How different the edge colours may be', kind: 'number', min: 0, max: 200, default: 10 }],
    run: (input, args) =>
      done(open(input).trim({ threshold: args.num('tolerance') })).catch(() => {
        throw new CommandError('The whole image is one colour, so there is nothing to keep.')
      }),
  },
  {
    name: 'adjust', label: 'Adjust', description: 'Change brightness, contrast, saturation and hue',
    params: [
      { name: 'brightness', label: 'Brightness %', kind: 'number', min: 0, max: 500, default: 100 },
      { name: 'contrast', label: 'Contrast %', kind: 'number', min: 0, max: 500, default: 100 },
      { name: 'saturation', label: 'Saturation %', kind: 'number', min: 0, max: 1000, default: 100 },
      { name: 'hue', label: 'Hue, in degrees', kind: 'number', min: -360, max: 360, default: 0 },
    ],
    run: (input, args) =>
      colors(input, (s) => {
        const contrast = args.num('contrast') / 100
        return s
          .modulate({ brightness: args.num('brightness') / 100, saturation: args.num('saturation') / 100, hue: (args.num('hue') + 360) % 360 })
          .linear(contrast, 128 * (1 - contrast))
      }),
  },
  {
    name: 'round', label: 'Round corners', description: 'Round the corners of an image',
    params: [{ name: 'radius', label: 'Corner radius', kind: 'number', min: 1, max: 4000, default: 40 }],
    run: (input, args) => cut(input, (g, w, h) => g.roundRect(0, 0, w, h, Math.min(args.num('radius'), w / 2, h / 2))),
  },
  {
    name: 'circle', label: 'Circle', description: 'Cut an image into a circle, like a profile picture',
    params: [],
    async run(input) {
      const { width, height } = await size(input)
      const side = Math.min(width, height)
      const square = await open(input).extract({ left: Math.floor((width - side) / 2), top: Math.floor((height - side) / 2), width: side, height: side }).png().toBuffer()
      return cut(square, (g, w) => g.arc(w / 2, w / 2, w / 2, 0, Math.PI * 2))
    },
  },
  {
    name: 'removewhite', label: 'Remove white', description: 'Make the white parts of an image transparent',
    params: [{ name: 'tolerance', label: 'How far from pure white still counts', kind: 'number', min: 0, max: 100, default: 0 }],
    run: (input, args) =>
      pixels(input, (px) => {
        const from = 255 - args.num('tolerance')
        for (let i = 0; i < px.length; i += 4) if (px[i] >= from && px[i + 1] >= from && px[i + 2] >= from) px[i + 3] = 0
      }),
  },
  {
    name: 'removebackground', label: 'Remove background', description: 'Cut out the background', premium: true, example: '/studio edit removebackground',
    params: [{ name: 'tolerance', label: 'How different a background colour may be', kind: 'number', min: 1, max: 200, default: 40 }],
    run: async (input, args) => ({ image: await removeBackground(input, args.num('tolerance')) }),
  },
  {
    name: 'convert', label: 'Convert', description: 'Change the file type',
    params: [{ name: 'filetype', label: 'File type', kind: 'choice', choices: FORMATS, default: 'png' }],
    async run(input, args) {
      const format = args.str('filetype') as (typeof FORMATS)[number]
      return { image: await sharp(input, { animated: true, limitInputPixels: 80_000_000 }).toFormat(format).toBuffer(), ext: format === 'jpeg' ? 'jpg' : format }
    },
  },
]

const effect: Omit<Op, 'section'>[] = [
  {
    name: 'blur', label: 'Blur', description: 'Blur an image, or an area of it',
    params: [{ name: 'radius', label: 'Strength', kind: 'number', min: 1, max: 200, default: 8 }, ...AREA],
    run: (input, args) => region(input, args, (part) => sharp(part).blur(args.num('radius')).png().toBuffer()),
  },
  {
    name: 'pixelate', label: 'Pixelate', description: 'Turn an image, or an area of it, into blocks',
    params: [{ name: 'block', label: 'Block size', kind: 'number', min: 2, max: 500, default: 12 }, ...AREA],
    run: (input, args) =>
      region(input, args, async (part) => {
        const { width, height } = await size(part)
        const block = args.num('block')
        const small = await sharp(part).resize(Math.max(1, Math.round(width / block)), Math.max(1, Math.round(height / block)), { fit: 'fill' }).png().toBuffer()
        return sharp(small).resize(width, height, { fit: 'fill', kernel: 'nearest' }).png().toBuffer()
      }),
  },
  {
    name: 'kernel', label: 'Kernel', description: 'Burn an image with a harsh filter', premium: true,
    params: [{ name: 'level', label: 'Strength', kind: 'number', min: -20, max: 20, required: true, default: 1 }],
    run(input, args) {
      const kernel = [-2, 0, -1, 0, 0, 0, -2, -1, 0, 0, -1, -1, 1, 1, 1, 0, 0, 1, 2, 0, 0, 0, 1, 0, 2].map((v) => v * args.num('level'))
      return colors(input, (s) => s.convolve({ width: 5, height: 5, kernel, scale: 1, offset: 0 }))
    },
  },
  {
    name: 'deepfry', label: 'Deep-fry', description: 'Deep-fry an image',
    params: [{ name: 'level', label: 'How fried', kind: 'number', min: 1, max: 10, default: 5 }],
    async run(input, args) {
      const level = args.num('level')
      const contrast = 1 + level * 0.25
      const fried = await colors(input, (s) => s.modulate({ saturation: 1 + level * 0.5 }).linear(contrast, 128 * (1 - contrast)).sharpen({ sigma: 1 + level / 2 }))
      // Bad JPEG quality is half of the look.
      return done(sharp(await sharp('image' in fried ? fried.image : input).flatten({ background: '#fff' }).jpeg({ quality: Math.max(1, 22 - level * 2) }).toBuffer()))
    },
  },
  {
    name: 'sharpen', label: 'Sharpen', description: 'Make an image crisper',
    params: [{ name: 'level', label: 'Strength', kind: 'number', min: 1, max: 10, default: 3 }],
    run: (input, args) => colors(input, (s) => s.sharpen({ sigma: 0.5 + args.num('level') / 2, m1: 1, m2: 2 + args.num('level') })),
  },
  { name: 'grayscale', label: 'Grayscale', description: 'Remove the colour', params: [], run: (input) => colors(input, (s) => s.grayscale()) },
  {
    name: 'sepia', label: 'Sepia', description: 'Make it look like an old photo', params: [],
    run: (input) => colors(input, (s) => s.toColourspace('srgb').recomb([[0.393, 0.769, 0.189], [0.349, 0.686, 0.168], [0.272, 0.534, 0.131]])),
  },
  { name: 'invert', label: 'Invert', description: 'Swap every colour for its opposite', params: [], run: (input) => colors(input, (s) => s.negate()) },
  {
    name: 'emboss', label: 'Emboss', description: 'Make it look pressed into paper', params: [],
    run: (input) => colors(input, (s) => s.convolve({ width: 3, height: 3, kernel: [-2, -1, 0, -1, 1, 1, 0, 1, 2], scale: 1, offset: 0 })),
  },
  {
    name: 'edges', label: 'Edges', description: 'Keep only the outlines', params: [],
    run: (input) => colors(input, (s) => s.grayscale().convolve({ width: 3, height: 3, kernel: [-1, -1, -1, -1, 8, -1, -1, -1, -1], scale: 1, offset: 0 })),
  },
  {
    name: 'vignette', label: 'Vignette', description: 'Darken the edges',
    params: [{ name: 'level', label: 'Strength %', kind: 'number', min: 1, max: 100, default: 60 }],
    async run(input, args) {
      const { image, canvas, g } = await canvasOf(input)
      const { width: w, height: h } = canvas
      g.drawImage(image, 0, 0)
      const fade = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.25, w / 2, h / 2, Math.hypot(w, h) / 2)
      fade.addColorStop(0, 'rgba(0,0,0,0)')
      fade.addColorStop(1, `rgba(0,0,0,${args.num('level') / 100})`)
      g.globalCompositeOperation = 'source-atop'
      g.fillStyle = fade
      g.fillRect(0, 0, w, h)
      return { image: await canvas.encode('png') }
    },
  },
  {
    name: 'posterize', label: 'Posterize', description: 'Use only a few shades of each colour',
    params: [{ name: 'shades', label: 'Shades', kind: 'number', min: 2, max: 32, default: 4 }],
    run: (input, args) =>
      pixels(input, (px) => {
        const steps = args.num('shades') - 1
        for (let i = 0; i < px.length; i += 4) for (let c = i; c < i + 3; c++) px[c] = Math.round((Math.round((px[c] / 255) * steps) / steps) * 255)
      }),
  },
  {
    name: 'tint', label: 'Tint', description: 'Colour the whole image',
    params: [
      { name: 'color', label: 'Colour', kind: 'color', required: true, default: 'purple' },
      { name: 'level', label: 'Strength %', kind: 'number', min: 1, max: 100, default: 50 },
    ],
    run: (input, args) =>
      pixels(input, (px) => {
        const { r, g, b } = args.color('color')
        const t = args.num('level') / 100
        for (let i = 0; i < px.length; i += 4) {
          const light = luma(px, i) / 255
          px[i] = px[i] * (1 - t) + r * light * t
          px[i + 1] = px[i + 1] * (1 - t) + g * light * t
          px[i + 2] = px[i + 2] * (1 - t) + b * light * t
        }
      }),
  },
  {
    name: 'noise', label: 'Noise', description: 'Add film grain',
    params: [{ name: 'level', label: 'Strength', kind: 'number', min: 1, max: 100, default: 25 }],
    run: (input, args) =>
      pixels(input, (px) => {
        const amount = args.num('level') * 2
        for (let i = 0; i < px.length; i += 4) {
          const n = (Math.random() - 0.5) * amount
          for (let c = i; c < i + 3; c++) px[c] = clampByte(px[c] + n)
        }
      }),
  },
  {
    name: 'colorblind', label: 'Colourblind', description: 'See an image as a colourblind person does',
    params: [{ name: 'type', label: 'Type', kind: 'choice', choices: Object.keys(COLORBLIND), default: 'Deuteranopia (no green)' }],
    run: (input, args) => colors(input, (s) => s.toColourspace('srgb').recomb(COLORBLIND[args.str('type')])),
  },
]

const add: Omit<Op, 'section'>[] = [
  {
    name: 'text', label: 'Text', description: 'Write text on an image', premium: true,
    params: [
      { name: 'text', label: 'Text', kind: 'text', max: 1000, required: true },
      { name: 'font', label: 'Font', kind: 'font', default: 'roboto' },
      { name: 'size', label: 'Size', kind: 'number', min: 1, max: 1000, default: 32 },
      { name: 'color', label: 'Colour', kind: 'color', default: 'white' },
      { name: 'position', label: 'Position', kind: 'position', default: 'center' },
      { name: 'outline', label: 'Outline colour', kind: 'color', slashOnly: true },
    ],
    async run(input, args) {
      const { image, canvas, g } = await canvasOf(input)
      g.drawImage(image, 0, 0)
      write(g, canvas.width, canvas.height, args.str('text'), args.str('position'), {
        font: args.str('font'),
        size: args.num('size'),
        fill: css(args.color('color')),
        outline: args.has('outline') ? css(args.color('outline')) : undefined,
      })
      return { image: await canvas.encode('png') }
    },
  },
  {
    name: 'image', label: 'Image', description: 'Put another image on top', premium: true,
    params: [
      { name: 'overlay', label: 'Image to add', kind: 'image', required: true },
      { name: 'position', label: 'Position', kind: 'position', default: 'center' },
      { name: 'width', label: 'Width (empty = its own size)', kind: 'number', min: 1, max: MAX_SIDE },
      { name: 'opacity', label: 'Opacity %', kind: 'number', min: 1, max: 100, default: 100 },
      { name: 'rotation', label: 'Rotation, in degrees', kind: 'number', min: -360, max: 360, default: 0 },
    ],
    async run(input, args) {
      let overlay = open(args.image('overlay')).autoOrient().ensureAlpha()
      if (args.has('width')) overlay = overlay.resize({ width: args.num('width') })
      let layer: Buffer = await overlay.png().toBuffer()
      if (args.num('rotation')) layer = await open(layer).rotate(-args.num('rotation'), { background: CLEAR }).png().toBuffer()
      const opacity = args.num('opacity') / 100
      if (opacity < 1) {
        const faded = await pixels(layer, (px) => {
          for (let i = 3; i < px.length; i += 4) px[i] = Math.round(px[i] * opacity)
        })
        if ('image' in faded) layer = faded.image
      }
      return paste(input, layer, args.str('position'))
    },
  },
  {
    name: 'caption', label: 'Caption', description: 'Add a caption bar above or below an image',
    params: [
      { name: 'text', label: 'Text', kind: 'text', max: 500, required: true },
      { name: 'side', label: 'Side', kind: 'choice', choices: ['Top', 'Bottom'], default: 'Top' },
      { name: 'font', label: 'Font', kind: 'font', default: 'font' },
      { name: 'color', label: 'Text colour', kind: 'color', default: 'black' },
      { name: 'background', label: 'Bar colour', kind: 'color', clear: true, default: 'white' },
    ],
    async run(input, args) {
      const { width } = await size(input)
      const px = Math.max(12, Math.round(width / 14))
      const ruler = createCanvas(1, 1).getContext('2d')
      ruler.font = font(args.str('font'), px)
      const lines = wrap(ruler, args.str('text'), width * 0.94)
      const bar = Math.round(px * 1.2 * lines.length + px * 0.9)
      const below = args.str('side') === 'Bottom'
      const { image, canvas, g } = await canvasOf(input, below ? { bottom: bar } : { top: bar })
      g.drawImage(image, 0, below ? 0 : bar)
      const y = below ? image.height : 0
      g.fillStyle = css(args.color('background'))
      g.fillRect(0, y, canvas.width, bar)
      g.translate(0, y)
      write(g, canvas.width, bar, lines.join('\n'), 'center', { font: args.str('font'), size: px, fill: css(args.color('color')) })
      return { image: await canvas.encode('png') }
    },
  },
  {
    name: 'meme', label: 'Meme text', description: 'Add big outlined text at the top and bottom',
    params: [
      { name: 'top', label: 'Top text', kind: 'text', max: 300 },
      { name: 'bottom', label: 'Bottom text', kind: 'text', max: 300 },
      { name: 'size', label: 'Size (empty = automatic)', kind: 'number', min: 1, max: 1000 },
    ],
    async run(input, args) {
      if (!args.has('top') && !args.has('bottom')) throw new CommandError('Write some text for the top or the bottom.')
      const { image, canvas, g } = await canvasOf(input)
      g.drawImage(image, 0, 0)
      const px = args.maybe('size') ?? Math.max(14, Math.round(canvas.width / 11))
      for (const side of ['top', 'bottom']) {
        if (args.has(side)) write(g, canvas.width, canvas.height, args.str(side).toUpperCase(), side, { font: 'Roboto-BoldCondensed', size: px, fill: '#fff', outline: '#000' })
      }
      return { image: await canvas.encode('png') }
    },
  },
  {
    name: 'watermark', label: 'Watermark', description: 'Repeat faint text across an image',
    params: [
      { name: 'text', label: 'Text', kind: 'text', max: 60, required: true },
      { name: 'opacity', label: 'Opacity %', kind: 'number', min: 1, max: 100, default: 25 },
      { name: 'size', label: 'Size (empty = automatic)', kind: 'number', min: 8, max: 500 },
      { name: 'color', label: 'Colour', kind: 'color', default: 'white' },
    ],
    async run(input, args) {
      const { image, canvas, g } = await canvasOf(input)
      g.drawImage(image, 0, 0)
      const px = args.maybe('size') ?? Math.max(12, Math.round(canvas.width / 18))
      g.font = font('Roboto-Bold', px)
      g.fillStyle = css(args.color('color'), args.num('opacity') / 100)
      g.textBaseline = 'middle'
      g.translate(canvas.width / 2, canvas.height / 2)
      g.rotate(-Math.PI / 6)
      const stepX = g.measureText(args.str('text')).width + px * 2
      const stepY = px * 3
      const reach = Math.hypot(canvas.width, canvas.height) / 2 + stepX
      for (let y = -reach, row = 0; y < reach; y += stepY, row++) for (let x = -reach - (row % 2) * (stepX / 2); x < reach; x += stepX) g.fillText(args.str('text'), x, y)
      return { image: await canvas.encode('png') }
    },
  },
  {
    name: 'shape', label: 'Shape', description: 'Draw a rectangle, ellipse or line',
    params: [
      { name: 'shape', label: 'Shape', kind: 'choice', choices: ['Rectangle', 'Rectangle outline', 'Ellipse', 'Ellipse outline', 'Line', 'Arrow'], default: 'Rectangle' },
      { name: 'color', label: 'Colour', kind: 'color', default: 'red' },
      { name: 'width', label: 'Width', kind: 'number', min: 1, max: MAX_SIDE, default: 100 },
      { name: 'height', label: 'Height', kind: 'number', min: 1, max: MAX_SIDE, default: 100 },
      { name: 'position', label: 'Position', kind: 'position', default: 'center' },
    ],
    async run(input, args) {
      const { image, canvas, g } = await canvasOf(input)
      g.drawImage(image, 0, 0)
      const [w, h] = [args.num('width'), args.num('height')]
      const { left, top } = place(args.str('position'), canvas.width, canvas.height, w, h)
      const shape = args.str('shape')
      g.fillStyle = g.strokeStyle = css(args.color('color'))
      g.lineWidth = Math.max(2, Math.round(Math.min(canvas.width, canvas.height) / 100))
      g.lineCap = 'round'
      g.beginPath()
      if (shape.startsWith('Rectangle')) g.rect(left, top, w, h)
      else if (shape.startsWith('Ellipse')) g.ellipse(left + w / 2, top + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2)
      else {
        g.moveTo(left, top)
        g.lineTo(left + w, top + h)
        if (shape === 'Arrow') {
          const angle = Math.atan2(h, w)
          const head = g.lineWidth * 5
          for (const turn of [-0.5, 0.5]) {
            g.moveTo(left + w, top + h)
            g.lineTo(left + w - head * Math.cos(angle + turn), top + h - head * Math.sin(angle + turn))
          }
        }
      }
      if (shape === 'Rectangle' || shape === 'Ellipse') g.fill()
      else g.stroke()
      return { image: await canvas.encode('png') }
    },
  },
  {
    name: 'border', label: 'Border', description: 'Put a border around an image',
    params: [
      { name: 'width', label: 'Thickness', kind: 'number', min: 1, max: 1000, default: 20 },
      { name: 'color', label: 'Colour', kind: 'color', default: 'white' },
    ],
    async run(input, args) {
      const side = args.num('width')
      const now = await size(input)
      checkSize(now.width + side * 2, now.height + side * 2)
      return done(open(input).extend({ top: side, bottom: side, left: side, right: side, background: args.color('color') }))
    },
  },
  {
    name: 'shadow', label: 'Shadow', description: 'Put a soft shadow behind an image',
    params: [
      { name: 'blur', label: 'Softness', kind: 'number', min: 0, max: 200, default: 20 },
      { name: 'offset', label: 'Distance', kind: 'number', min: 0, max: 500, default: 10 },
      { name: 'color', label: 'Colour', kind: 'color', default: 'black' },
      { name: 'background', label: 'Colour behind it', kind: 'color', clear: true, default: 'transparent' },
    ],
    async run(input, args) {
      const [blur, offset] = [args.num('blur'), args.num('offset')]
      const pad = blur * 2
      const { image, canvas, g } = await canvasOf(input, { top: pad, left: pad, right: pad + offset, bottom: pad + offset })
      g.fillStyle = css(args.color('background'))
      g.fillRect(0, 0, canvas.width, canvas.height)
      g.shadowColor = css(args.color('color'), 0.7)
      g.shadowBlur = blur
      g.shadowOffsetX = g.shadowOffsetY = offset
      g.drawImage(image, pad, pad)
      return { image: await canvas.encode('png') }
    },
  },
  {
    name: 'bubble', label: 'Speech bubble', description: 'Put a speech bubble at the top', params: [],
    async run(input) {
      const { width, height } = await size(input)
      const bubble = await sharp(path.join(ASSETS_DIR, 'bubble.png')).resize(width, Math.max(1, Math.floor(height / 4)), { fit: 'fill' }).png().toBuffer()
      return done(open(input).composite([{ input: bubble, top: 0, left: 0 }]))
    },
  },
]

const tool: Omit<Op, 'section'>[] = [
  {
    name: 'getcolors', label: 'Colours', description: 'List every colour in an image', premium: true, params: [],
    async run(input) {
      const { data, info } = await open(input).toColourspace('srgb').removeAlpha().raw().toBuffer({ resolveWithObject: true })
      const seen = new Map<number, number>()
      for (let i = 0; i < data.length; i += info.channels) {
        const c = (data[i] << 16) | (data[i + 1] << 8) | data[i + 2]
        seen.set(c, (seen.get(c) ?? 0) + 1)
      }
      const hex = (c: number) => toHex(c >> 16, (c >> 8) & 0xff, c & 0xff)
      const sorted = [...seen].sort((a, b) => b[1] - a[1])
      const total = info.width * info.height
      const top = sorted.slice(0, 5).map(([c, n]) => `\`${hex(c)}\` ${((n / total) * 100).toFixed(1)}%`)
      return {
        text: `**${sorted.length.toLocaleString('en')}** colours. Most common:\n${top.join('\n')}`,
        files: [{ attachment: Buffer.from(sorted.map(([c]) => hex(c)).join('\n')), name: 'colors.txt' }],
      }
    },
  },
  {
    name: 'extract_text', label: 'Read text', description: 'Copy the text out of an image', premium: true, params: [],
    async run(input) {
      const key = process.env.API_NINJAS_KEY
      if (!key) throw new CommandError("Reading text from images isn't set up on this bot (missing API_NINJAS_KEY).")
      const form = new FormData()
      const jpeg = await open(input).flatten({ background: '#fff' }).resize(2000, 2000, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 80 }).toBuffer()
      form.append('image', new Blob([new Uint8Array(jpeg)], { type: 'image/jpeg' }), 'image.jpg')
      const items = await fetchJson<{ text: string; bounding_box: { y1: number } }[]>('https://api.api-ninjas.com/v1/imagetotext', {
        method: 'POST',
        body: form,
        headers: { 'X-Api-Key': key },
      })
      // Group words into lines by rounding their top edge to the nearest 10px.
      const lines = new Map<number, string[]>()
      for (const item of items) {
        const y = Math.floor(item.bounding_box.y1 / 10) * 10
        lines.set(y, [...(lines.get(y) ?? []), item.text])
      }
      const text = [...lines.entries()].sort(([a], [b]) => a - b).map(([, words]) => words.join(' ')).join('\n')
      return { text: text.slice(0, 2000) || 'No text found.' }
    },
  },
  {
    name: 'details', label: 'Details', description: "Show an image's size, shape and file type", params: [],
    async run(input) {
      const m = await open(input).metadata()
      const common = (a: number, b: number): number => (b ? common(b, a % b) : a)
      const d = common(m.width, m.height)
      return {
        text: [
          `**Size:** ${m.width}×${m.height} (${((m.width * m.height) / 1e6).toFixed(2)} megapixels)`,
          `**Shape:** ${m.width / d < 100 ? `${m.width / d}:${m.height / d}` : (m.width / m.height).toFixed(2)}`,
          `**File type:** ${m.format}, ${(input.length / 1024).toLocaleString('en', { maximumFractionDigits: 0 })} KB`,
          `**Transparency:** ${m.hasAlpha ? 'yes' : 'no'}`,
        ].join('\n'),
      }
    },
  },
]

/** Keep only what is inside a drawn outline. */
async function cut(input: Buffer, outline: (g: SKRSContext2D, w: number, h: number) => void): Promise<Result> {
  const { image, canvas, g } = await canvasOf(input)
  g.beginPath()
  outline(g, canvas.width, canvas.height)
  g.clip()
  g.drawImage(image, 0, 0)
  return { image: await canvas.encode('png') }
}

const blank = (width: number, height: number, background: ReturnType<typeof parseColor>) =>
  sharp({ create: { width, height, channels: 4, background } }).png().toBuffer()

/** Draw one image on another. What falls outside is cut off. */
async function paste(base: Buffer, layer: Buffer, position: string): Promise<Result> {
  const { image, canvas, g } = await canvasOf(base)
  g.drawImage(image, 0, 0)
  const top = await loadImage(await open(layer).png().toBuffer())
  const at = place(position, canvas.width, canvas.height, top.width, top.height)
  if (at.left >= canvas.width || at.top >= canvas.height || at.left + top.width <= 0 || at.top + top.height <= 0) {
    throw new CommandError(`That position is completely outside the image, which is ${canvas.width}×${canvas.height}.`)
  }
  g.drawImage(top, at.left, at.top)
  return { image: await canvas.encode('png') }
}

/** A blank picture to start from, with its size written on it. */
export async function placeholder(width: number, height: number, color: string, text?: string): Promise<Buffer> {
  checkSize(width, height)
  const back = parseColor(color, true)
  const canvas = createCanvas(width, height)
  const g = canvas.getContext('2d')
  g.fillStyle = css(back)
  g.fillRect(0, 0, width, height)
  const dark = back.alpha && 0.299 * back.r + 0.587 * back.g + 0.114 * back.b < 140
  const label = text ?? `${width}×${height}`
  if (label.trim()) write(g, width, height, label, 'center', { font: 'Roboto-Bold', size: Math.max(8, Math.round(Math.min(width / 7, height / 3))), fill: dark ? '#ffffffb0' : '#000000a0' })
  return canvas.encode('png')
}

const within = (section: Section) => (op: Omit<Op, 'section'>): Op => ({ ...op, section })

export const OPS: readonly Op[] = [...edit.map(within('edit')), ...effect.map(within('effect')), ...add.map(within('add')), ...tool.map(within('tool'))]

export const findOp = (section: string, name: string) => OPS.find((o) => o.section === section && o.name === name)

/**
 * Get a picture ready to edit: turned the right way up, and refused when it is too big to work on.
 * Animated images lose their animation as soon as they are edited, except by converting them.
 */
export async function prepare(input: Buffer): Promise<Buffer> {
  const meta = await open(input).metadata().catch(() => null)
  if (!meta?.width || !meta.height) throw new CommandError("That file isn't an image I can read.")
  if (meta.width * meta.height > MAX_PIXELS) throw new CommandError(`That image is ${meta.width}×${meta.height}, which is too big to edit. The limit is ${MAX_PIXELS / 1e6} megapixels.`)
  return (meta.orientation ?? 1) > 1 ? open(input).autoOrient().png().toBuffer() : input
}

/** Make an image fit in an upload, by giving up quality first and size after that. */
export async function shrink(input: Buffer, limit: number): Promise<Buffer> {
  if (input.length <= limit) return input
  const { width } = await size(input)
  let out = input
  for (let scale = 1; out.length > limit; scale *= 0.8) {
    if (scale < 0.1) throw new CommandError('The result is too big to upload.')
    out = await open(input).resize({ width: Math.max(1, Math.round(width * scale)) }).webp({ quality: 90 }).toBuffer()
  }
  return out
}
