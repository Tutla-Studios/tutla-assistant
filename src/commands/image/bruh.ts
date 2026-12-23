import sharp from 'sharp'
import { defineCommand, slash, named, required } from '@/bot/command'
import { CommandError } from '@/bot/helpers/errors'
import { fetchBuffer } from '@/bot/helpers/http'
import { file } from '@/bot/helpers/replies'

const CREDIT = 'Made by <@914245831748632636> | [Github](<https://github.com/Tycho10101/bruh-python/>)'

/** .bruh format: uint32 LE width, uint32 LE height, then one line of RRGGBB hex per row. */
async function toBruh(input: Buffer): Promise<Buffer> {
  const { data, info } = await sharp(input).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  const header = Buffer.alloc(8)
  header.writeUInt32LE(info.width, 0)
  header.writeUInt32LE(info.height, 4)
  const rows: string[] = []
  for (let y = 0; y < info.height; y++) {
    const start = y * info.width * 3
    rows.push(data.subarray(start, start + info.width * 3).toString('hex'))
  }
  return Buffer.concat([header, Buffer.from(rows.join('\n'), 'utf8')])
}

async function fromBruh(input: Buffer): Promise<Buffer> {
  if (input.length < 8) throw new CommandError('Invalid .bruh file.')
  const width = input.readUInt32LE(0)
  const height = input.readUInt32LE(4)
  if (!width || !height || width * height > 16_000_000) throw new CommandError('Invalid .bruh file.')
  const rows = input.subarray(8).toString('utf8').split(/\r?\n/)
  const raw = Buffer.alloc(width * height * 3)
  for (let y = 0; y < height; y++) {
    const row = rows[y] ?? ''
    if (!/^[0-9a-f]*$/i.test(row)) throw new CommandError(`Invalid hex data on row ${y + 1}.`)
    Buffer.from(row.slice(0, width * 6), 'hex').copy(raw, y * width * 3)
  }
  return sharp(raw, { raw: { width, height, channels: 3 } }).png().toBuffer()
}

export default defineCommand({
  category: 'Image',
  scope: 'Global',
  help: 'Converts an image to the .bruh format, or a .bruh file back to an image.',
  premium: true,
  data: slash('bruh', 'Bruh/Debruh a File')
    .addAttachmentOption(required('file', 'Image (to bruh) or .bruh file (to debruh)'))
    .addBooleanOption(named('bruh', 'true = image → .bruh, false = .bruh → image (default true)')),

  async execute(ctx) {
    const upload = ctx.options.getAttachment('file', true)
    const bruh = ctx.options.getBoolean('bruh') ?? true

    if (bruh) {
      if (upload.size > 80_000) {
        await ctx.reply('File is too big!')
        return
      }
      await ctx.deferReply()
      const out = await toBruh(await fetchBuffer(upload.url))
      await ctx.followUp({ content: CREDIT, files: [file(out, 'image.bruh')] })
    } else {
      if (upload.size > 10 * 1024 * 1024) {
        await ctx.reply('File is too big!')
        return
      }
      await ctx.deferReply()
      const out = await fromBruh(await fetchBuffer(upload.url))
      await ctx.followUp({ content: CREDIT, files: [file(out, 'image.png')] })
    }
  },
})
