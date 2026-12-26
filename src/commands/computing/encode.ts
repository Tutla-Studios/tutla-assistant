import { defineCommand, slash, named, required } from '@/bot/command'
import { clip } from '@/bot/helpers/text'

type Format = 'base64' | 'binary'

/** Text in a format and back. Null when `text` isn't valid in that format. */
const CODECS: Record<Format, { label: string; encode(text: string): string; decode(text: string): string | null }> = {
  base64: {
    label: 'Base64',
    encode: (text) => Buffer.from(text, 'utf8').toString('base64'),
    decode: (text) => {
      const clean = text.trim()
      return /^[A-Za-z0-9+/_-]*={0,2}$/.test(clean) ? Buffer.from(clean, 'base64').toString('utf8') : null
    },
  },
  binary: {
    label: 'Binary',
    encode: (text) => [...text].map((c) => c.codePointAt(0)!.toString(2).padStart(8, '0')).join(' '),
    decode: (text) => {
      const bytes = text.trim().split(/\s+/)
      return bytes.every((b) => /^[01]+$/.test(b)) ? bytes.map((b) => String.fromCodePoint(parseInt(b, 2))).join('') : null
    },
  },
}

export default defineCommand({
  category: 'Computing',
  help: 'Encodes text to Base64 or binary, or decodes it back (this used to be /base64 and /binary).',
  example: '/encode format: Binary text: hi',
  data: slash('encode', 'Base64 or binary encode/decode')
    .addStringOption((o) =>
      o
        .setName('format')
        .setDescription('Which encoding')
        .setRequired(true)
        .addChoices({ name: 'Base64', value: 'base64' }, { name: 'Binary', value: 'binary' }),
    )
    .addStringOption(required('text', 'Text to encode/decode'))
    .addBooleanOption(named('decode', 'Decode instead of encode')),

  async execute(ctx) {
    const codec = CODECS[ctx.options.getString('format', true) as Format] ?? CODECS.base64
    const text = ctx.options.getString('text', true)
    if (ctx.options.getBoolean('decode')) {
      const out = codec.decode(text)
      await ctx.reply(out === null ? `Invalid ${codec.label.toLowerCase()}.` : clip(`${codec.label} decoded: \`${out}\``))
    } else {
      await ctx.reply(clip(`${codec.label} encoded: \`${codec.encode(text)}\``))
    }
  },
})
