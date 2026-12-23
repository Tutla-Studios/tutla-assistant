import { SlashCommandBuilder, AttachmentBuilder, type ChatInputCommandInteraction } from 'discord.js'
import { CommandCategory, CommandScope } from '@/bot/command-types'
import { infoEmbed } from '@/bot/helpers/embeds'
import { CommandError } from '@/bot/helpers/errors'
import { fetchBuffer } from '@/bot/helpers/http'
import { randInt } from '@/bot/helpers/random'
import { clip } from '@/bot/helpers/text'

export const scope = CommandScope.All
export const category = CommandCategory.AI
export const help = 'Generates an image from a text prompt, in the style you pick.'
export const premium = true

/** What each style adds to the prompt. */
const STYLES: Record<string, { label: string; prompt: (text: string) => string }> = {
  default: { label: 'Default', prompt: (t) => t },
  realistic: { label: 'Realistic photo', prompt: (t) => `${t}, photorealistic, detailed photograph, natural light` },
  cartoon: { label: 'Cartoon character', prompt: (t) => `cartoon character of ${t}, bold outlines, flat bright colors, full body, plain background` },
  anime: { label: 'Anime', prompt: (t) => `${t}, anime style, clean line art, vibrant` },
  pixel: { label: 'Pixel art', prompt: (t) => `${t}, pixel art, 16-bit game sprite style` },
  render: { label: '3D render', prompt: (t) => `${t}, 3D render, soft studio lighting` },
  painting: { label: 'Oil painting', prompt: (t) => `${t}, oil painting, visible brush strokes` },
}
const AVATAR = 'avatar'

export const data = new SlashCommandBuilder()
  .setName('image')
  .setDescription('Generate an AI Image')
  .addStringOption((opt) => opt.setName('prompt').setDescription('What to generate').setRequired(true).setMaxLength(800))
  .addStringOption((opt) =>
    opt
      .setName('style')
      .setDescription('How it should look')
      .addChoices(
        ...Object.entries(STYLES).map(([value, s]) => ({ name: s.label, value })),
        { name: 'Cartoon avatar (instant, same prompt = same face)', value: AVATAR },
      ),
  )

async function generate(prompt: string): Promise<Buffer> {
  // The service is free and shared, and now and then turns a request away that works a moment later.
  for (let attempt = 0; attempt < 3; attempt++) {
    const image = await fetchBuffer(
      `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?width=1024&height=1024&seed=${randInt(1, 1_000_000)}&nologo=true`,
      { signal: AbortSignal.timeout(90_000) },
    ).catch(() => null)
    if (image?.length) return image
    await new Promise((done) => setTimeout(done, 3000))
  }
  throw new CommandError('The image service is busy. Try again in a minute.')
}

export async function execute(ctx: ChatInputCommandInteraction) {
  const prompt = ctx.options.getString('prompt', true)
  const style = ctx.options.getString('style') ?? 'default'
  await ctx.deferReply()

  const image =
    style === AVATAR
      ? await fetchBuffer(`https://api.dicebear.com/9.x/adventurer/png?size=256&backgroundColor=b6e3f4,c0aede,d1d4f9&seed=${encodeURIComponent(prompt)}`)
      : await generate(STYLES[style].prompt(prompt))

  await ctx.editReply({
    embeds: [
      infoEmbed(style === AVATAR ? 'Cartoon avatar' : STYLES[style].label)
        .setDescription(clip(prompt, 1000))
        .setImage('attachment://image.png'),
    ],
    files: [new AttachmentBuilder(image, { name: 'image.png' })],
  })
}
