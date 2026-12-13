/** The menu under an edited image: pick a section, then press an operation. */
import {
  ActionRowBuilder,
  AttachmentBuilder,
  ButtonBuilder,
  ButtonStyle,
  FileUploadBuilder,
  LabelBuilder,
  ModalBuilder,
  StringSelectMenuBuilder,
  TextInputBuilder,
  TextInputStyle,
  type Attachment,
  type ButtonInteraction,
  type Message,
  type ModalMessageModalSubmitInteraction,
  type ModalSubmitInteraction,
  type StringSelectMenuInteraction,
} from 'discord.js'
import { CommandError } from '@/bot/utils/http'
import { commandCheck, premiumCheck } from '@/bot/utils/checks'
import { FONTS, readImage } from '@/bot/utils/images'
import { findOp, OPS, prepare, SECTIONS, shrink, type Op, type Section } from './ops'
import { Args, parseParam, POSITIONS, type Param } from './params'

// ── history ──────────────────────────────────────────────────────────────────

/**
 * Earlier versions of the images being edited, for undo. The current one is always read from its
 * message, so after a restart only undo is lost.
 */
const history = new Map<string, Buffer[]>()
const MAX_STEPS = 15
const MAX_BYTES = 256 * 1024 * 1024

function remember(messageId: string, image: Buffer) {
  const steps = [...(history.get(messageId) ?? []), image]
  // The first version is kept for "Start over".
  if (steps.length > MAX_STEPS) steps.splice(1, 1)
  history.delete(messageId)
  history.set(messageId, steps)
  let total = 0
  for (const list of history.values()) for (const b of list) total += b.length
  for (const [id, list] of history) {
    if (total <= MAX_BYTES || id === messageId) break
    for (const b of list) total -= b.length
    history.delete(id)
  }
}

// ── drawing ──────────────────────────────────────────────────────────────────

const PREMIUM = '🔮'

export function menuRows(section: Section, messageId?: string) {
  const rows: ActionRowBuilder<StringSelectMenuBuilder | ButtonBuilder>[] = [
    new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(
      new StringSelectMenuBuilder().setCustomId('photoshop:section').addOptions(
        Object.entries(SECTIONS).map(([value, s]) => ({ value, label: s.label, description: s.description, default: value === section })),
      ),
    ),
  ]
  const buttons = OPS.filter((o) => o.section === section).map((o) => {
    const button = new ButtonBuilder().setCustomId(`photoshop:do:${o.section}:${o.name}`).setLabel(o.label).setStyle(ButtonStyle.Primary)
    return o.premium ? button.setEmoji(PREMIUM) : button
  })
  for (let i = 0; i < buttons.length; i += 5) rows.push(new ActionRowBuilder<ButtonBuilder>().addComponents(buttons.slice(i, i + 5)))
  const undoable = !!messageId && !!history.get(messageId)?.length
  rows.push(
    new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder().setCustomId('photoshop:undo').setLabel('Undo').setStyle(ButtonStyle.Secondary).setDisabled(!undoable),
      new ButtonBuilder().setCustomId('photoshop:reset').setLabel('Start over').setStyle(ButtonStyle.Secondary).setDisabled(!undoable),
      new ButtonBuilder().setCustomId('photoshop:done').setLabel('Done').setStyle(ButtonStyle.Success),
    ),
  )
  return rows
}

/** The section the menu of a message is showing. */
function sectionOf(message: Message): Section {
  for (const row of message.components) {
    if (!('components' in row)) continue
    for (const c of row.components) {
      if ('options' in c) {
        const chosen = c.options.find((o) => o.default)?.value
        if (chosen && chosen in SECTIONS) return chosen as Section
      }
    }
  }
  return 'edit'
}

const EXT: [string, number[]][] = [['png', [0x89, 0x50]], ['jpg', [0xff, 0xd8]], ['gif', [0x47, 0x49]], ['webp', [0x52, 0x49]]]

export function imageFile(image: Buffer, ext?: string) {
  const known = ext ?? EXT.find(([, magic]) => magic.every((b, i) => image[i] === b))?.[0] ?? 'png'
  return new AttachmentBuilder(image, { name: `image.${known}` })
}

function modalFor(op: Op): ModalBuilder {
  const modal = new ModalBuilder().setCustomId(`photoshop:modal:${op.section}:${op.name}`).setTitle(op.label)
  for (const p of op.params.filter((p) => !p.slashOnly)) modal.addLabelComponents(modalInput(p))
  return modal
}

function modalInput(p: Param): LabelBuilder {
  const label = new LabelBuilder().setLabel(p.label)
  const required = !!p.required
  if (p.kind === 'image') {
    return label.setFileUploadComponent(new FileUploadBuilder().setCustomId(p.name).setRequired(required).setMinValues(1).setMaxValues(1))
  }
  if (p.kind === 'choice' || p.kind === 'font') {
    const values = p.kind === 'font' ? FONTS : p.choices
    return label.setStringSelectMenuComponent(
      new StringSelectMenuBuilder()
        .setCustomId(p.name)
        .setRequired(required)
        .addOptions(values.slice(0, 25).map((v) => ({ label: v, value: v, default: v === p.default }))),
    )
  }
  const input = new TextInputBuilder()
    .setCustomId(p.name)
    .setRequired(required)
    .setStyle(p.kind === 'text' && p.max > 100 ? TextInputStyle.Paragraph : TextInputStyle.Short)
    .setMaxLength(p.kind === 'text' ? p.max : 40)
  if (p.default !== undefined) input.setValue(String(p.default))
  if (p.kind === 'number') input.setPlaceholder(`${p.min} to ${p.max}`)
  if (p.kind === 'color') label.setDescription(`A name like red, or a hex code like #ff8800${p.clear ? ', or transparent' : ''}`)
  if (p.kind === 'position') label.setDescription(`${POSITIONS.join(', ')}, or x, y in pixels`)
  return label.setTextInputComponent(input)
}

// ── running ──────────────────────────────────────────────────────────────────

type MenuInteraction = ButtonInteraction | StringSelectMenuInteraction | ModalSubmitInteraction

const currentImage = (message: Message): Attachment => {
  const image = message.attachments.find((a) => a.name.startsWith('image.')) ?? message.attachments.first()
  if (!image) throw new CommandError("I can't find the image anymore. Run the command again.")
  return image
}

/** Only whoever ran the command may edit its image. Their ID is on the message, so this survives restarts. */
function checkOwner(i: MenuInteraction) {
  const owner = i.message?.interactionMetadata?.user.id
  if (owner && owner !== i.user.id) throw new CommandError('This is someone else\'s image. Run `/photoshop open` to edit your own.')
}

const busy = new Set<string>()

/** One edit at a time for each message: two at once would both start from the same image. */
async function exclusive(message: Message, run: () => Promise<void>) {
  if (busy.has(message.id)) throw new CommandError('Still working on the last edit.')
  busy.add(message.id)
  try {
    await run()
  } finally {
    busy.delete(message.id)
  }
}

/** Run an operation on the image of a menu's message. */
async function apply(i: ButtonInteraction | ModalMessageModalSubmitInteraction, op: Op, values: Record<string, string | number | Buffer | undefined>) {
  await exclusive(i.message, async () => {
    if (!i.deferred) await i.deferUpdate()
    const before = await prepare(await readImage(currentImage(i.message)))
    const result = await op.run(before, new Args(values))
    if (!('image' in result)) {
      await i.followUp({ content: result.text, files: result.files, ephemeral: true })
      return
    }
    remember(i.message.id, before)
    const image = await shrink(result.image, i.attachmentSizeLimit)
    await i.editReply({ attachments: [], files: [imageFile(image, image === result.image ? result.ext : undefined)], components: menuRows(op.section, i.message.id) })
  })
}

export async function onButton(i: ButtonInteraction) {
  checkOwner(i)
  const [, action, section, name] = i.customId.split(':')

  if (action === 'do') {
    const op = findOp(section, name)
    if (!op) throw new CommandError("That button doesn't work anymore. Run the command again.")
    // A modal has to open within 3 seconds, and nothing can be said before it: check only what could refuse it.
    if (op.premium && !(await premiumCheck(i))) return
    if (op.params.length) {
      await i.showModal(modalFor(op))
      return
    }
    if (!(await commandCheck(i, { premium: op.premium, account: op.premium }))) return
    await apply(i, op, {})
    return
  }

  if (action === 'done') {
    history.delete(i.message.id)
    await i.update({ components: [] })
    return
  }

  const steps = history.get(i.message.id)
  if (!steps?.length) throw new CommandError("There's nothing to undo.")
  await exclusive(i.message, async () => {
    await i.deferUpdate()
    const image = action === 'reset' ? steps[0] : steps[steps.length - 1]
    if (action === 'reset') history.delete(i.message.id)
    else steps.pop()
    await i.editReply({ attachments: [], files: [imageFile(image)], components: menuRows(sectionOf(i.message), i.message.id) })
  })
}

export async function onSelect(i: StringSelectMenuInteraction) {
  checkOwner(i)
  await i.update({ components: menuRows(i.values[0] as Section, i.message.id) })
}

export async function onModal(i: ModalSubmitInteraction) {
  if (!i.isFromMessage()) return
  checkOwner(i)
  const [, , section, name] = i.customId.split(':')
  const op = findOp(section, name)
  if (!op) throw new CommandError("That form doesn't work anymore. Run the command again.")

  const values: Record<string, string | number | Buffer | undefined> = {}
  let upload: Attachment | undefined
  for (const p of op.params) {
    if (p.slashOnly) {
      values[p.name] = parseParam(p, undefined)
    } else if (p.kind === 'image') {
      upload = i.fields.getUploadedFiles(p.name)?.first()
      if (!upload) throw new CommandError(`${p.label} is required.`)
    } else {
      values[p.name] = parseParam(p, p.kind === 'choice' || p.kind === 'font' ? i.fields.getStringSelectValues(p.name)[0] : i.fields.getTextInputValue(p.name))
    }
  }
  if (!(await commandCheck(i, { premium: op.premium, account: op.premium }))) return
  await i.deferUpdate()
  if (upload) values[op.params.find((p) => p.kind === 'image')!.name] = await prepare(await readImage(upload))
  await apply(i, op, values)
}
