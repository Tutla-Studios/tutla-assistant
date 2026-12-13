import {
  SlashCommandBuilder,
  type AutocompleteInteraction,
  type ChatInputCommandInteraction,
  type SlashCommandSubcommandBuilder,
} from 'discord.js'
import { CommandCategory, CommandScope, type CommandMeta } from '@/bot/commands/types'
import { CommandError } from '@/bot/utils/http'
import { FONTS, readImage } from '@/bot/utils/images'
import { imageFile, menuRows, onButton, onModal, onSelect } from '@/bot/studio/menu'
import { findOp, OPS, placeholder, prepare, SECTIONS, shrink, type Op, type Section } from '@/bot/studio/ops'
import { Args, COLORS, parseParam, POSITIONS, type Param } from '@/bot/studio/params'

export const scope = CommandScope.All
export const category = CommandCategory.Image
export const help = 'Edits images in Discord: crop, resize, add text and captions, or use effects like blur and deep-fry.'
export const subcommands: Record<string, CommandMeta> = {
  open: { help: 'Opens an image in the editor: a menu under the image with every edit, effect and tool, and undo.', example: '/studio open' },
  placeholder: { help: 'Makes a blank placeholder image of any size and colour, and opens it in the editor.' },
  ...Object.fromEntries(OPS.map((o) => [`${o.section} ${o.name}`, { help: `${o.description}.`, premium: o.premium, example: o.example }])),
}

function addOption(s: SlashCommandSubcommandBuilder, p: Param) {
  const base = <T extends { setName(n: string): T; setDescription(d: string): T; setRequired(r: boolean): T }>(o: T) =>
    // What has a default doesn't have to be filled in.
    o.setName(p.name).setDescription(p.label).setRequired(!!p.required && !('default' in p && p.default !== undefined))
  switch (p.kind) {
    case 'number':
      return s.addIntegerOption((o) => base(o).setMinValue(p.min).setMaxValue(p.max))
    case 'image':
      return s.addAttachmentOption((o) => base(o))
    case 'choice':
      return s.addStringOption((o) => base(o).addChoices(...p.choices.map((c) => ({ name: c, value: c }))))
    case 'text':
      return s.addStringOption((o) => base(o).setMaxLength(p.max))
    default:
      return s.addStringOption((o) => base(o).setAutocomplete(true))
  }
}

function build(s: SlashCommandSubcommandBuilder, op: Op) {
  s.setName(op.name).setDescription(op.description)
  s.addAttachmentOption((o) => o.setName('image').setDescription('Image').setRequired(true))
  // Discord wants the required options first.
  const needed = (p: Param) => !!p.required && !('default' in p && p.default !== undefined)
  for (const p of [...op.params].sort((a, b) => Number(needed(b)) - Number(needed(a)))) addOption(s, p)
  return s
}

export const data = new SlashCommandBuilder()
  .setName('studio')
  .setDescription('Edit images')
  .addSubcommand((s) =>
    s
      .setName('open')
      .setDescription('Open an image in the editor')
      .addAttachmentOption((o) => o.setName('image').setDescription('Image').setRequired(true)),
  )
  .addSubcommand((s) =>
    s
      .setName('placeholder')
      .setDescription('Make a blank image')
      .addIntegerOption((o) => o.setName('width').setDescription('Width').setRequired(true).setMinValue(1).setMaxValue(4000))
      .addIntegerOption((o) => o.setName('height').setDescription('Height').setRequired(true).setMinValue(1).setMaxValue(4000))
      .addStringOption((o) => o.setName('color').setDescription('Colour (default silver)').setAutocomplete(true))
      .addStringOption((o) => o.setName('text').setDescription('Text (default: the size)').setMaxLength(100)),
  )

for (const [section, info] of Object.entries(SECTIONS)) {
  data.addSubcommandGroup((g) => {
    g.setName(section).setDescription(info.description)
    for (const op of OPS.filter((o) => o.section === section)) g.addSubcommand((s) => build(s, op))
    return g
  })
}

export async function autocomplete(ctx: AutocompleteInteraction) {
  const { name, value } = ctx.options.getFocused(true)
  const op = findOp(ctx.options.getSubcommandGroup(false) ?? '', ctx.options.getSubcommand())
  const param = op?.params.find((p) => p.name === name) ?? { kind: 'color', clear: true }
  const all =
    param.kind === 'font' ? FONTS
    : param.kind === 'position' ? [...POSITIONS]
    : [...('clear' in param && param.clear ? ['transparent'] : []), ...Object.keys(COLORS)]
  const typed = value.trim().toLowerCase()
  const found = all.filter((v) => v.toLowerCase().includes(typed)).sort((a, b) => Number(!a.toLowerCase().startsWith(typed)) - Number(!b.toLowerCase().startsWith(typed)))
  // Exact pixels and hex codes aren't in the list, but are fine to send.
  if (!found.length && param.kind !== 'font' && typed) found.push(value.trim())
  await ctx.respond(found.slice(0, 25).map((v) => ({ name: v.slice(0, 100), value: v.slice(0, 100) })))
}

export async function execute(ctx: ChatInputCommandInteraction) {
  const group = ctx.options.getSubcommandGroup(false)
  const sub = ctx.options.getSubcommand()
  await ctx.deferReply()

  const show = async (image: Buffer, section: Section, ext?: string) => {
    const small = await shrink(image, ctx.attachmentSizeLimit)
    await ctx.editReply({ files: [imageFile(small, small === image ? ext : undefined)], components: menuRows(section) })
  }

  if (sub === 'placeholder') {
    const { options: o } = ctx
    await show(await placeholder(o.getInteger('width', true), o.getInteger('height', true), o.getString('color') ?? 'silver', o.getString('text') ?? undefined), 'add')
    return
  }

  const input = await prepare(await readImage(ctx.options.getAttachment('image', true)))
  if (sub === 'open') {
    await show(input, 'edit')
    return
  }

  const op = findOp(group ?? '', sub)
  if (!op) throw new CommandError('Unknown command.')
  const values: Record<string, string | number | Buffer | undefined> = {}
  for (const p of op.params) {
    values[p.name] = p.kind === 'image' ? await prepare(await readImage(ctx.options.getAttachment(p.name, true))) : parseParam(p, ctx.options.get(p.name)?.value as string | number | undefined)
  }
  const result = await op.run(input, new Args(values))
  if ('image' in result) {
    await show(result.image, op.section, result.ext)
    return
  }
  // The image goes along, so the menu has something to edit.
  const original = await shrink(input, ctx.attachmentSizeLimit)
  await ctx.editReply({ content: result.text, files: [imageFile(original), ...(result.files ?? [])], components: menuRows(op.section) })
}

export { onButton as button, onModal as modal, onSelect as select }
