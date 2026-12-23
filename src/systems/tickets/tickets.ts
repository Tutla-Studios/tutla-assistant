/**
 * Tickets: a message that opens a private thread or channel for a member and the staff. Only the panel is in
 * the database. Who a ticket belongs to is in the IDs of its buttons, and whether it is closed in Discord.
 */
import {
  ActionRowBuilder, AttachmentBuilder, ButtonBuilder, ButtonStyle, ChannelType, ModalBuilder, OverwriteType, PermissionFlagsBits, StringSelectMenuBuilder, TextInputBuilder, TextInputStyle,
  type AnySelectMenuInteraction, type AnyThreadChannel, type ButtonInteraction, type Guild, type GuildMember, type Message, type MessageActionRowComponentBuilder, type ModalSubmitInteraction, type TextChannel,
} from 'discord.js'
import { SettingError } from '@/systems/settings/builder'
import { infoEmbed } from '@/bot/helpers/embeds'
import { CommandError } from '@/bot/helpers/errors'
import type { TicketOption, TicketPanelConfig } from './types'
import { prisma } from '@/lib/database/prisma'
import { getConfig } from '@/systems/shared/config'
import { json, knownRoles, line, maybeEmoji, maybePostable, object, objects, oneOf, saved, whole } from '@/systems/shared/input'
import { buildMessage, channelValues, parseSpec, serverValues, userValues } from '@/systems/shared/messages'
import { putPanel, removePanel } from '@/systems/shared/panels'
import { rowsOf } from '@/systems/roles/roles'

export const MAX_PANELS = 15

// ── setting up ───────────────────────────────────────────────────────────────

export async function saveTicketPanel(guild: Guild, id: unknown, raw: unknown): Promise<void> {
  const input = object(raw)
  const { ticketPanels } = await getConfig(guild.id)
  const now = ticketPanels.find((p) => p.id === id)
  if (id !== null && !now) throw new SettingError('That ticket panel no longer exists.')
  if (!now && ticketPanels.length >= MAX_PANELS) throw new SettingError(`A server can have at most ${MAX_PANELS} ticket panels.`)

  const options = objects(input.options, 25, 'kinds of ticket').map((o): TicketOption => ({
    label: line(o.label, 1, 80, 'The name of a kind of ticket'),
    description: line(o.description, 0, 100, 'A description'),
    emoji: maybeEmoji(guild, o.emoji).emoji,
  }))
  if (!options.length) throw new SettingError('Add at least one kind of ticket.')
  const kind = oneOf(input.kind, ['thread', 'channel'], 'Choose threads or channels.')
  const categoryId = kind === 'channel' && input.categoryId ? String(input.categoryId) : null
  if (categoryId && categoryId !== now?.categoryId && guild.channels.cache.get(categoryId)?.type !== ChannelType.GuildCategory) throw new SettingError('Choose a category in this server.')

  const next = {
    name: line(input.name, 1, 60, 'The name'),
    enabled: input.enabled !== false,
    channelId: String(input.channelId ?? ''),
    message: parseSpec(input.message, 'panel'),
    style: oneOf(input.style, ['dropdown', 'buttons'], 'Choose a menu or buttons.'),
    options,
    kind,
    categoryId,
    staffRoleIds: knownRoles(guild, input.staffRoleIds),
    pingStaff: input.pingStaff === true,
    askReason: input.askReason === true,
    openMessage: parseSpec(input.openMessage, 'ticket'),
    limit: whole(input.limit ?? 1, 1, 10, 'The number of tickets'),
    transcriptChannelId: maybePostable(guild, input.transcriptChannelId, now?.transcriptChannelId, 'channel for transcripts'),
  }
  const me = guild.members.me
  const channel = guild.channels.cache.get(next.channelId)
  if (kind === 'thread') {
    if (channel && channel.type !== ChannelType.GuildText) throw new SettingError('Private threads only work in an ordinary text channel. Choose another channel, or use ticket channels.')
    if (channel && me && !channel.permissionsFor(me).has([PermissionFlagsBits.CreatePrivateThreads, PermissionFlagsBits.SendMessagesInThreads, PermissionFlagsBits.ManageThreads])) {
      throw new SettingError(`Let Tutla Assistant create private threads, write in threads and manage threads in #${channel.name}.`)
    }
  } else if (!me?.permissions.has([PermissionFlagsBits.ManageChannels, PermissionFlagsBits.ManageRoles])) {
    throw new SettingError('Tutla Assistant needs the Manage Channels and Manage Roles permissions to make ticket channels.')
  }

  const silent = next.staffRoleIds.map((id) => guild.roles.cache.get(id)!).find((r) => !r.mentionable)
  if (silent && (kind === 'thread' || next.pingStaff) && !me?.permissions.has(PermissionFlagsBits.MentionEveryone)) {
    throw new SettingError(`Tutla Assistant can't mention @${silent.name}, which is how its members get into a ticket. Let everyone mention the role, or give Tutla Assistant the permission to mention all roles.`)
  }

  const data = { ...next, message: json(next.message), options: json(next.options), staffRoleIds: json(next.staffRoleIds), openMessage: json(next.openMessage) }
  const row = now ?? (await prisma.ticketPanel.create({ data: { guildId: guild.id, ...data } }))
  try {
    const message = await putPanel(guild, now, next.channelId, next.message, panelComponents({ ...next, id: row.id }))
    await saved(guild, prisma.ticketPanel.update({ where: { id: row.id }, data: { ...data, messageId: message.id } }))
  } catch (err) {
    if (!now) await prisma.ticketPanel.delete({ where: { id: row.id } })
    throw err
  }
}

export async function deleteTicketPanel(guild: Guild, id: unknown): Promise<void> {
  const now = (await getConfig(guild.id)).ticketPanels.find((p) => p.id === id)
  if (!now) throw new SettingError('That ticket panel no longer exists.')
  await saved(guild, prisma.ticketPanel.deleteMany({ where: { id: now.id, guildId: guild.id } }))
  await removePanel(guild, now)
}

function panelComponents({ id, style, options, enabled }: Pick<TicketPanelConfig, 'id' | 'style' | 'options' | 'enabled'>): ActionRowBuilder<MessageActionRowComponentBuilder>[] {
  if (style === 'dropdown') {
    const menu = new StringSelectMenuBuilder()
      .setCustomId(`ticket:open:${id}`)
      .setPlaceholder(enabled ? 'Open a ticket' : 'Tickets are closed')
      .setDisabled(!enabled)
      .addOptions(options.map((o, i) => ({ label: o.label, value: String(i), ...(o.description ? { description: o.description } : {}), ...(o.emoji ? { emoji: o.emoji } : {}) })))
    return [new ActionRowBuilder<MessageActionRowComponentBuilder>().addComponents(menu)]
  }
  return rowsOf(options.map((o, i) => {
    const button = new ButtonBuilder().setCustomId(`ticket:open:${id}:${i}`).setLabel(o.label).setStyle(ButtonStyle.Primary).setDisabled(!enabled)
    return o.emoji ? button.setEmoji(o.emoji) : button
  }))
}

// ── opening ──────────────────────────────────────────────────────────────────

type Ticket = TextChannel | AnyThreadChannel

const marker = (panelId: number, userId: string) => `ticket:${panelId}:${userId}`
const slug = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 40) || 'ticket'

/** Open tickets of a member. Closing locks a thread, and takes a channel away from the member. */
async function openTickets(guild: Guild, panel: TicketPanelConfig, member: GuildMember): Promise<Ticket[]> {
  if (panel.kind === 'channel') {
    return [...guild.channels.cache.values()].filter(
      (c): c is TextChannel => c.type === ChannelType.GuildText && !!c.topic?.includes(marker(panel.id, member.id)) && !!c.permissionOverwrites.cache.get(member.id)?.allow.has(PermissionFlagsBits.ViewChannel),
    )
  }
  const { threads } = await guild.channels.fetchActiveThreads()
  const named = [...threads.values()].filter((t) => t.parentId === panel.channelId && t.type === ChannelType.PrivateThread && t.ownerId === guild.client.user.id && !t.locked && t.name.endsWith(`-${slug(member.user.username)}`))
  // Another member's name can end the same way.
  const inside = await Promise.all(named.map((t) => t.members.fetch(member.id).catch(() => null)))
  return named.filter((_, i) => inside[i])
}

/** Members whose ticket is being made, so clicking twice doesn't make two. */
const opening = new Set<string>()

async function getPanel(guild: Guild, id: string | undefined): Promise<TicketPanelConfig | undefined> {
  return (await getConfig(guild.id)).ticketPanels.find((p) => p.id === Number(id))
}

async function create(guild: Guild, member: GuildMember, panel: TicketPanelConfig, option: TicketOption, name: string, staff: string[]): Promise<Ticket> {
  const reason = `Ticket of ${member.user.username}`
  if (panel.kind === 'thread') {
    const parent = guild.channels.cache.get(panel.channelId)
    if (parent?.type !== ChannelType.GuildText) throw new Error('its channel is gone')
    const thread = await parent.threads.create({ name, type: ChannelType.PrivateThread, invitable: false, autoArchiveDuration: 10_080, reason })
    await thread.members.add(member.id)
    return thread
  }
  // Discord refuses to give out permissions the bot doesn't have itself.
  const usable = (...permissions: bigint[]) => permissions.filter((p) => guild.members.me?.permissions.has(p))
  const access = usable(PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.AttachFiles, PermissionFlagsBits.EmbedLinks)
  return guild.channels.create({
    name,
    type: ChannelType.GuildText,
    parent: panel.categoryId && guild.channels.cache.has(panel.categoryId) ? panel.categoryId : null,
    topic: `${option.label} · ${marker(panel.id, member.id)}`,
    reason,
    permissionOverwrites: [
      { id: guild.id, type: OverwriteType.Role, deny: [PermissionFlagsBits.ViewChannel] },
      { id: guild.client.user.id, type: OverwriteType.Member, allow: [...access, ...usable(PermissionFlagsBits.ManageChannels)] },
      { id: member.id, type: OverwriteType.Member, allow: access },
      ...staff.map((id) => ({ id, type: OverwriteType.Role, allow: access })),
    ],
  })
}

async function open(guild: Guild, member: GuildMember, panel: TicketPanelConfig, option: TicketOption, reason: string): Promise<Ticket> {
  const key = marker(panel.id, member.id)
  if (opening.has(key)) throw new CommandError('Your ticket is already being made.')
  opening.add(key)
  try {
    const existing = await openTickets(guild, panel, member)
    if (existing.length >= panel.limit) throw new CommandError(`You already have ${existing.length === 1 ? 'an open ticket' : `${existing.length} open tickets`}: ${existing.slice(0, 5).join(', ')}`)
    const name = `${slug(option.label)}-${slug(member.user.username)}`
    const staff = panel.staffRoleIds.filter((id) => guild.roles.cache.has(id))
    const ticket = await create(guild, member, panel, option, name, staff).catch((err: Error) => {
      console.warn(`Can't open a ticket in ${guild.name}:`, err.message)
      throw new CommandError("I can't open a ticket here right now. Please tell the staff that I may be missing a permission.")
    })
    const values = { ...serverValues(guild), ...userValues(member.user, member), ...channelValues(ticket), 'ticket.type': option.label, 'ticket.reason': reason }
    const built = buildMessage(panel.openMessage, values, { ping: [member.id] })
    await ticket.send({ ...built, components: [controls(panel.id, member.id, false)] })
    if (staff.length) {
      // Mentioning a role in a private thread is also what lets its members in.
      const mention = await ticket.send({ content: staff.map((id) => `<@&${id}>`).join(' '), allowedMentions: { roles: staff }, ...(panel.pingStaff ? {} : { flags: 4096 /* no notification */ }) })
      if (panel.kind === 'channel' && !panel.pingStaff) await mention.delete().catch(() => null)
    }
    return ticket
  } finally {
    opening.delete(key)
  }
}

function controls(panelId: number, userId: string, closed: boolean): ActionRowBuilder<MessageActionRowComponentBuilder> {
  const button = (action: string, label: string, style: ButtonStyle) => new ButtonBuilder().setCustomId(`ticket:${action}:${panelId}:${userId}`).setLabel(label).setStyle(style)
  return new ActionRowBuilder<MessageActionRowComponentBuilder>().addComponents(
    closed
      ? [button('reopen', 'Reopen', ButtonStyle.Success), button('transcript', 'Transcript', ButtonStyle.Secondary), button('delete', 'Delete', ButtonStyle.Danger)]
      : [button('close', 'Close', ButtonStyle.Danger), button('claim', 'Claim', ButtonStyle.Success), button('transcript', 'Transcript', ButtonStyle.Secondary)],
  )
}

// ── using ────────────────────────────────────────────────────────────────────

const mayControl = (member: GuildMember, panel: TicketPanelConfig | undefined) =>
  member.permissions.any([PermissionFlagsBits.Administrator, PermissionFlagsBits.ManageGuild, PermissionFlagsBits.ManageChannels]) || !!panel?.staffRoleIds.some((id) => member.roles.cache.has(id))

export async function onTicketComponent(i: ButtonInteraction | AnySelectMenuInteraction | ModalSubmitInteraction): Promise<void> {
  if (!i.inCachedGuild()) return
  const [, action, panelId, rest] = i.customId.split(':')
  const panel = await getPanel(i.guild, panelId)

  if (action === 'open' || action === 'reason') {
    // Choosing the same thing again should work, so put the menu back to nothing.
    if (i.isAnySelectMenu() && panel) void i.message.edit({ components: panelComponents(panel) }).catch(() => null)
    const option = panel?.options[Number(i.isAnySelectMenu() ? i.values[0] : rest)]
    if (!panel?.enabled || !option) throw new CommandError("You can't open this kind of ticket anymore.")
    if (action === 'open' && panel.askReason && !i.isModalSubmit()) {
      const input = new TextInputBuilder().setCustomId('reason').setLabel('What is it about?').setStyle(TextInputStyle.Paragraph).setMaxLength(1000)
      await i.showModal(new ModalBuilder().setCustomId(`ticket:reason:${panel.id}:${panel.options.indexOf(option)}`).setTitle(option.label.slice(0, 45)).addComponents(new ActionRowBuilder<TextInputBuilder>().addComponents(input)))
      return
    }
    await i.deferReply({ ephemeral: true })
    const ticket = await open(i.guild, i.member, panel, option, i.isModalSubmit() ? i.fields.getTextInputValue('reason') : '')
    await i.editReply(`Your ticket is open: ${ticket}`)
    return
  }

  if (!i.isButton()) return
  const ticket = i.channel
  if (!ticket || (ticket.type !== ChannelType.GuildText && !ticket.isThread())) return
  const staff = mayControl(i.member, panel)
  if (!staff && !(action === 'close' && i.user.id === rest)) throw new CommandError('Only the staff can do that.')
  const id = Number(panelId)

  switch (action) {
    case 'claim': {
      const embed = infoEmbed().setDescription(`${i.member} is taking care of this ticket.`)
      await i.reply({ embeds: [embed], allowedMentions: { parse: [] } })
      const row = controls(id, rest, false)
      row.components[1].setDisabled(true)
      if (row.components[1] instanceof ButtonBuilder) row.components[1].setLabel(`Claimed by ${i.member.displayName}`.slice(0, 80))
      await i.message.edit({ components: [row] }).catch(() => null)
      return
    }
    case 'close': {
      await i.deferReply()
      await i.message.edit({ components: [] }).catch(() => null)
      if (ticket.isThread()) await ticket.setLocked(true, `Closed by ${i.user.username}`)
      else await ticket.permissionOverwrites.edit(rest, { ViewChannel: false, SendMessages: false }).catch(() => null)
      await i.editReply({ embeds: [infoEmbed('Ticket closed').setDescription(`Closed by ${i.member}.`)], components: [controls(id, rest, true)], allowedMentions: { parse: [] } })
      if (panel?.transcriptChannelId) await sendTranscript(i.guild, ticket, panel.transcriptChannelId, i.user.username).catch((err) => console.warn(`Can't post a transcript in ${i.guild.name}:`, err.message))
      if (ticket.isThread()) await ticket.members.remove(rest).catch(() => null)
      return
    }
    case 'reopen': {
      await i.deferUpdate()
      if (ticket.isThread()) {
        await ticket.setLocked(false, `Reopened by ${i.user.username}`)
        await ticket.members.add(rest).catch(() => null)
      } else {
        await ticket.permissionOverwrites.edit(rest, { ViewChannel: true, SendMessages: true })
      }
      await i.editReply({ components: [] })
      await ticket.send({ content: `<@${rest}>`, embeds: [infoEmbed('Ticket reopened').setDescription(`Reopened by ${i.member}.`)], components: [controls(id, rest, false)], allowedMentions: { users: [rest] } })
      return
    }
    case 'transcript': {
      await i.deferReply({ ephemeral: true })
      await i.editReply({ files: [await transcript(ticket)] })
      return
    }
    case 'delete': {
      await i.reply('Deleting this ticket in a few seconds.')
      setTimeout(() => void ticket.delete(`Ticket deleted by ${i.user.username}`).catch((err: Error) => console.warn(`Can't delete a ticket in ${i.guild.name}:`, err.message)), 4000)
    }
  }
}

async function transcript(ticket: Ticket): Promise<AttachmentBuilder> {
  const messages: Message[] = []
  for (let before: string | undefined; messages.length < 2000; ) {
    const page = [...(await ticket.messages.fetch({ limit: 100, before })).values()]
    messages.push(...page)
    if (page.length < 100) break
    before = page.at(-1)!.id
  }
  const lines = messages.reverse().map((m) => {
    const embeds = m.embeds.map((e) => [e.title, e.description, ...e.fields.map((f) => `${f.name}: ${f.value}`)].filter(Boolean).join('\n    '))
    const files = m.attachments.map((a) => `[file: ${a.name} ${a.url}]`)
    return `[${m.createdAt.toISOString().slice(0, 19).replace('T', ' ')}] ${m.author.username}: ${[m.content, ...embeds, ...files].filter(Boolean).join('\n    ')}`
  })
  return new AttachmentBuilder(Buffer.from(`${ticket.name} in ${ticket.guild.name}\n\n${lines.join('\n')}\n`), { name: `${slug(ticket.name)}.txt` })
}

async function sendTranscript(guild: Guild, ticket: Ticket, channelId: string, by: string) {
  const channel = guild.channels.cache.get(channelId)
  if (channel?.isTextBased()) await channel.send({ embeds: [infoEmbed(`Ticket ${ticket.name}`).setDescription(`Closed by ${by}.`)], files: [await transcript(ticket)] })
}
