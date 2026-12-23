/** The message editor in Discord: a private preview with buttons. Everything that has a custom message uses it. */
import { randomBytes } from 'node:crypto'
import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelSelectMenuBuilder,
  LabelBuilder,
  ModalBuilder,
  PermissionFlagsBits,
  StringSelectMenuBuilder,
  TextInputBuilder,
  TextInputStyle,
  type ButtonInteraction,
  type ChatInputCommandInteraction,
  type ModalSubmitInteraction,
} from 'discord.js'
import { emptyEmbed, isEmpty, LIMITS, type EmbedSpec, type MessageSpec } from '@/lib/messages/message-spec'
import { CONTEXTS, sampleValues, type TemplateContext } from '@/lib/messages/template'
import { cacheDelete, cacheGet, cacheSet } from '@/lib/database/redis'
import { SettingError } from '@/systems/settings/builder'
import { CommandError } from '@/bot/helpers/errors'
import { clip } from '@/bot/helpers/text'
import type { GreetingKind } from '@/systems/greetings/types'
import { buildMessage, channelValues, parseSpec, serverValues, userValues } from './messages'
import { saveAutoResponse } from '@/systems/autoresponder/save'
import { saveEmbed, sendEmbed } from '@/systems/embeds/embeds'
import { saveGreeting } from '@/systems/greetings/save'
import { saveStarboard } from '@/systems/starboards/save'
import { POSTABLE } from './input'

export type Target =
  | { type: 'embed'; name: string }
  | { type: 'greeting'; kind: GreetingKind; part: 'message' | 'dm' }
  | { type: 'starboard'; id: number; mode: 'board' | 'log' }
  | { type: 'autoresponder'; id: number; trigger: string }

interface Draft {
  userId: string
  guildId: string
  target: Target
  spec: MessageSpec
}

const context = (t: Target): TemplateContext =>
  t.type === 'greeting' ? t.kind : t.type === 'starboard' ? (t.mode === 'board' ? 'starBoard' : 'starLog') : t.type

const describe = (t: Target): string => {
  switch (t.type) {
    case 'embed': return t.name ? `the embed "${t.name}"` : 'a new embed'
    case 'greeting': return t.part === 'dm' ? 'the direct message for new members' : `the ${t.kind} message`
    case 'starboard': return t.mode === 'board' ? 'the starboard\'s message' : 'the message for each starred message'
    case 'autoresponder': return `the answer to "${t.trigger}"`
  }
}

// ── drafts ───────────────────────────────────────────────────────────────────

const HOUR = 3600
/** Redis keeps drafts through a restart. This keeps them when there is no Redis. */
const local = new Map<string, Draft>()

async function saveDraft(id: string, draft: Draft) {
  local.delete(id)
  local.set(id, draft)
  if (local.size > 500) local.delete(local.keys().next().value!)
  await cacheSet(`draft:${id}`, draft, 12 * HOUR)
}

async function loadDraft(i: ButtonInteraction | ModalSubmitInteraction): Promise<{ id: string; draft: Draft }> {
  const id = i.customId.split(':')[2]
  const draft = local.get(id) ?? (await cacheGet<Draft>(`draft:${id}`))
  if (!draft || draft.userId !== i.user.id || draft.guildId !== i.guildId) throw new CommandError('This editor has expired. Run the command again.')
  if (!i.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) throw new CommandError('You need this permission: Manage Server.')
  return { id, draft }
}

// ── drawing ──────────────────────────────────────────────────────────────────

function view(i: ChatInputCommandInteraction | ButtonInteraction | ModalSubmitInteraction, id: string, { target, spec }: Draft, notice = '') {
  if (!i.inCachedGuild()) throw new CommandError('This only works in servers I have been added to.')
  const button = (action: string, label: string, style = ButtonStyle.Secondary) => new ButtonBuilder().setCustomId(`embed:${action}:${id}`).setLabel(label).setStyle(style)
  const values = { ...sampleValues(context(target)), ...serverValues(i.guild), ...userValues(i.user, i.member), ...channelValues(i.channel) }
  const built = isEmpty(spec) ? null : buildMessage(spec, values)
  const head = `${notice ? `${notice}\n` : ''}-# Editing ${describe(target)}. ${built ? 'Preview:' : 'It is still empty.'}`
  return {
    content: clip(`${head}\n${built?.content ?? ''}`),
    embeds: built?.embeds ?? [],
    allowedMentions: { parse: [] },
    components: [
      new ActionRowBuilder<ButtonBuilder>().addComponents(
        button('content', 'Text'),
        button('embed', 'Embed text'),
        button('author', 'Author and footer'),
        button('look', 'Images and colour'),
      ),
      new ActionRowBuilder<ButtonBuilder>().addComponents(
        button('field', 'Add field'),
        button('unfield', 'Remove field').setDisabled(!spec.embed?.fields.length),
        button('unembed', 'Remove embed').setDisabled(!spec.embed),
        button('variables', 'Variables'),
      ),
      new ActionRowBuilder<ButtonBuilder>().addComponents(
        button('save', 'Save', ButtonStyle.Success).setDisabled(!built),
        ...(target.type === 'embed' ? [button('send', 'Send', ButtonStyle.Primary).setDisabled(!built)] : []),
      ),
    ],
  }
}

/** Open the editor. The interaction must be deferred as ephemeral. */
export async function openEditor(i: ChatInputCommandInteraction, target: Target, spec: MessageSpec) {
  const id = randomBytes(6).toString('hex')
  const draft: Draft = { userId: i.user.id, guildId: i.guildId!, target, spec }
  await saveDraft(id, draft)
  await i.editReply(view(i, id, draft))
}

const input = (id: string, label: string, value: string, max: number, long = false, hint?: string) => {
  const box = new LabelBuilder()
    .setLabel(label)
    .setTextInputComponent(new TextInputBuilder().setCustomId(id).setRequired(false).setMaxLength(Math.min(max, 4000)).setStyle(long ? TextInputStyle.Paragraph : TextInputStyle.Short).setValue(value.slice(0, 4000)))
  return hint ? box.setDescription(hint) : box
}

const yesNo = (id: string, label: string, value: boolean) =>
  new LabelBuilder().setLabel(label).setStringSelectMenuComponent(
    new StringSelectMenuBuilder().setCustomId(id).addOptions({ label: 'Yes', value: 'yes', default: value }, { label: 'No', value: 'no', default: !value }),
  )

function modalFor(action: string, id: string, { target, spec }: Draft): ModalBuilder {
  const e = spec.embed ?? emptyEmbed()
  const modal = new ModalBuilder().setCustomId(`embed:${action}:${id}`)
  const IMAGE = 'A link, or a variable like ${user.avatar}'
  switch (action) {
    case 'content':
      return modal.setTitle('Text above the embed').addLabelComponents(input('content', 'Text', spec.content, LIMITS.content, true, 'Can have variables, like ${user.name}'))
    case 'embed':
      return modal.setTitle('Embed text').addLabelComponents(
        input('title', 'Title', e.title, LIMITS.title),
        input('description', 'Description', e.description, LIMITS.description, true, 'Can have variables, like ${user.name}'),
        input('url', 'Link of the title', e.url, LIMITS.url),
      )
    case 'author':
      return modal.setTitle('Author and footer').addLabelComponents(
        input('authorName', 'Author', e.authorName, LIMITS.authorName),
        input('authorIcon', "Author's icon", e.authorIcon, LIMITS.url, false, IMAGE),
        input('authorUrl', "Author's link", e.authorUrl, LIMITS.url),
        input('footer', 'Footer', e.footer, LIMITS.footer),
        input('footerIcon', "Footer's icon", e.footerIcon, LIMITS.url, false, IMAGE),
      )
    case 'look':
      return modal.setTitle('Images and colour').addLabelComponents(
        input('color', 'Colour', e.color, 7, false, 'A hex code like #ff8800'),
        input('image', 'Image', e.image, LIMITS.url, false, IMAGE),
        input('thumbnail', 'Small image in the corner', e.thumbnail, LIMITS.url, false, IMAGE),
        yesNo('timestamp', 'Show the time', e.timestamp),
      )
    case 'field':
      return modal.setTitle('Add field').addLabelComponents(input('name', 'Name', '', LIMITS.fieldName), input('value', 'Text', '', LIMITS.fieldValue, true), yesNo('inline', 'Next to other fields', false))
    case 'unfield':
      return modal.setTitle('Remove field').addLabelComponents(
        new LabelBuilder().setLabel('Field').setStringSelectMenuComponent(
          new StringSelectMenuBuilder().setCustomId('field').addOptions(e.fields.map((f, n) => ({ label: clip(`${n + 1}. ${f.name}`, 100), value: String(n) }))),
        ),
      )
    case 'save':
      return modal.setTitle('Save embed').addLabelComponents(input('name', 'Name', target.type === 'embed' ? target.name : '', 60))
    default:
      return modal.setTitle('Send embed').addLabelComponents(
        new LabelBuilder().setLabel('Channel').setChannelSelectMenuComponent(new ChannelSelectMenuBuilder().setCustomId('channel').setChannelTypes(...POSTABLE)),
      )
  }
}

// ── buttons and modals ───────────────────────────────────────────────────────

/** What the user can fix is shown to them. */
const friendly = <T>(run: Promise<T>): Promise<T> =>
  run.catch((err) => {
    throw err instanceof SettingError ? new CommandError(err.message) : err
  })

export async function onEditorButton(i: ButtonInteraction) {
  const { id, draft } = await loadDraft(i)
  const action = i.customId.split(':')[1]

  if (action === 'variables') {
    const list = CONTEXTS[context(draft.target)].map((v) => `\`\${${v.name}}\` ${v.description}`).join('\n')
    await i.reply({ content: clip(`${list}\n\nWhen a variable can be empty, say what to use instead: \`\${user.nickname || "friend"}\``), ephemeral: true })
    return
  }
  if (action === 'unembed') {
    draft.spec = { ...draft.spec, embed: null }
    await saveDraft(id, draft)
    await i.update(view(i, id, draft))
    return
  }
  // Embeds need a name. Everything else already has its place.
  if (action === 'save' && draft.target.type !== 'embed') {
    await i.deferUpdate()
    await friendly(saveTo(i, draft))
    local.delete(id)
    await cacheDelete(`draft:${id}`)
    await i.editReply({ ...view(i, id, draft, '**Saved.**'), components: [] })
    return
  }
  await i.showModal(modalFor(action, id, draft))
}

async function saveTo(i: ButtonInteraction, { target, spec }: Draft) {
  if (!i.inCachedGuild()) return
  if (target.type === 'greeting') await saveGreeting(i.guild, target.kind, { [target.part]: spec })
  if (target.type === 'starboard') await saveStarboard(i.guild, target.id, { message: spec })
  if (target.type === 'autoresponder') await saveAutoResponse(i.guild, target.id, { message: spec })
}

export async function onEditorModal(i: ModalSubmitInteraction) {
  if (!i.isFromMessage() || !i.inCachedGuild()) return
  const { id, draft } = await loadDraft(i)
  const action = i.customId.split(':')[1]
  const get = (name: string) => i.fields.getTextInputValue(name)
  const yes = (name: string) => i.fields.getStringSelectValues(name)[0] === 'yes'

  if (action === 'save' && draft.target.type === 'embed') {
    const { name } = await friendly(saveEmbed(i.guild, get('name'), draft.spec))
    draft.target.name = name
    await saveDraft(id, draft)
    await i.update(view(i, id, draft, `**Saved as "${name}".** Send it again any time with \`/embed send\`.`))
    return
  }
  if (action === 'send') {
    const picked = i.fields.getSelectedChannels('channel', true).first()
    const channel = i.guild.channels.cache.get(picked!.id)
    const may = channel?.permissionsFor(i.member)
    if (!may?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages])) throw new CommandError("You can't send messages in that channel.")
    await i.deferUpdate()
    const url = await friendly(sendEmbed(i.guild, picked!.id, draft.spec, { sender: { ...userValues(i.user, i.member) }, everyone: may.has(PermissionFlagsBits.MentionEveryone) }))
    await i.editReply(view(i, id, draft, `**Sent:** ${url}`))
    return
  }

  const before = draft.spec.embed ?? emptyEmbed()
  const merge = (change: Partial<EmbedSpec>) => ({ ...draft.spec, embed: { ...before, ...change } })
  let next: MessageSpec
  switch (action) {
    case 'content': next = { ...draft.spec, content: get('content') }; break
    case 'embed': next = merge({ title: get('title'), description: get('description'), url: get('url') }); break
    case 'author': next = merge({ authorName: get('authorName'), authorIcon: get('authorIcon'), authorUrl: get('authorUrl'), footer: get('footer'), footerIcon: get('footerIcon') }); break
    case 'look': next = merge({ color: get('color') && `#${get('color').trim().replace(/^#/, '')}`, image: get('image'), thumbnail: get('thumbnail'), timestamp: yes('timestamp') }); break
    case 'field': next = merge({ fields: [...before.fields, { name: get('name'), value: get('value'), inline: yes('inline') }] }); break
    case 'unfield': next = merge({ fields: before.fields.filter((_, n) => String(n) !== i.fields.getStringSelectValues('field')[0]) }); break
    default: return
  }
  // Setting a colour before writing anything is fine: only saving needs the rest.
  draft.spec = isEmpty(next) ? next : await friendly((async () => parseSpec(next, context(draft.target)))())
  await saveDraft(id, draft)
  await i.update(view(i, id, draft))
}
