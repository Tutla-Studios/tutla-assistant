/** Roles for everyone who joins, and roles members choose themselves. */
import {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, StringSelectMenuBuilder,
  type AnySelectMenuInteraction, type ButtonInteraction, type Guild, type GuildMember, type Message, type MessageActionRowComponentBuilder, type PartialMessage, type User,
} from 'discord.js'
import { SettingError } from '@/systems/settings/builder'
import { CommandError } from '@/bot/helpers/errors'
import type { AutoRoleConfig, ReactionRoleConfig, RoleOption } from './types'
import { prisma } from '@/lib/database/prisma'
import { emojiKey, getConfig } from '@/systems/shared/config'
import { giveable, json, line, maybeEmoji, object, objects, oneOf, saved } from '@/systems/shared/input'
import { parseSpec } from '@/systems/shared/messages'
import { putPanel, removePanel } from '@/systems/shared/panels'

// ── autoroles ────────────────────────────────────────────────────────────────

export async function saveAutoRoles(guild: Guild, raw: unknown): Promise<AutoRoleConfig> {
  const input = object(raw)
  const now = (await getConfig(guild.id)).autoRoles
  const next = {
    roleIds: 'roleIds' in input ? giveable(guild, input.roleIds, now.roleIds) : now.roleIds,
    botRoleIds: 'botRoleIds' in input ? giveable(guild, input.botRoleIds, now.botRoleIds) : now.botRoleIds,
  }
  const data = { roleIds: json(next.roleIds), botRoleIds: json(next.botRoleIds) }
  await saved(guild, prisma.autoRole.upsert({ where: { guildId: guild.id }, update: data, create: { guildId: guild.id, ...data } }))
  return next
}

export async function giveAutoRoles(member: GuildMember): Promise<void> {
  const { autoRoles } = await getConfig(member.guild.id)
  const ids = (member.user.bot ? autoRoles.botRoleIds : autoRoles.roleIds).filter((id) => member.guild.roles.cache.get(id)?.editable)
  if (ids.length) await member.roles.add(ids, 'Autorole').catch((err) => console.warn(`Can't give a new member of ${member.guild.name} their roles:`, err.message))
}

// ── reaction roles ───────────────────────────────────────────────────────────

export const MAX_ROLE_MESSAGES = 25

export async function saveReactionRole(guild: Guild, id: unknown, raw: unknown): Promise<void> {
  const input = object(raw)
  const { reactionRoles } = await getConfig(guild.id)
  const now = reactionRoles.find((r) => r.id === id)
  if (id !== null && !now) throw new SettingError('That message no longer exists.')
  if (!now && reactionRoles.length >= MAX_ROLE_MESSAGES) throw new SettingError(`A server can have at most ${MAX_ROLE_MESSAGES} reaction role messages.`)

  const style = oneOf(input.style, ['buttons', 'dropdown', 'reactions'], 'Choose buttons, a menu or reactions.')
  const rows = objects(input.options, style === 'reactions' ? 20 : 25, 'roles')
  if (!rows.length) throw new SettingError('Add at least one role.')
  const roleIds = rows.map((r) => String(r.roleId ?? ''))
  if (new Set(roleIds).size !== roleIds.length) throw new SettingError('Every role can only be in there once.')
  giveable(guild, roleIds, now?.options.map((o) => o.roleId) ?? [], { max: 25 })
  const options = rows.map((r): RoleOption => {
    const label = line(r.label, 0, 80, 'A label') || (guild.roles.cache.get(String(r.roleId))?.name ?? 'Role').slice(0, 80)
    const emoji = maybeEmoji(guild, r.emoji)
    if (style === 'reactions' && !emoji.emoji) throw new SettingError(`Choose an emoji for ${label}.`)
    return { roleId: String(r.roleId), label, ...emoji }
  })
  if (style === 'reactions' && new Set(options.map((o) => o.emojiKey)).size !== options.length) throw new SettingError('Every role needs an emoji of its own.')

  const next = {
    name: line(input.name, 1, 60, 'The name'),
    channelId: String(input.channelId ?? ''),
    message: parseSpec(input.message, 'panel'),
    style,
    mode: oneOf(input.mode, ['toggle', 'single', 'keep'], 'Choose how the roles work.'),
    options,
  }
  const data = { ...next, message: json(next.message), options: json(next.options) }
  // The buttons have the ID in them, so a new one is saved before it is posted.
  const row = now ?? (await prisma.reactionRole.create({ data: { guildId: guild.id, ...data } }))
  try {
    const message = await putPanel(guild, now, next.channelId, next.message, roleComponents({ ...next, id: row.id }))
    await saved(guild, prisma.reactionRole.update({ where: { id: row.id }, data: { ...data, messageId: message.id } }))
    void syncReactions(message, style === 'reactions' ? options : [], now?.style === 'reactions' ? now.options : [])
  } catch (err) {
    if (!now) await prisma.reactionRole.delete({ where: { id: row.id } })
    throw err
  }
}

export async function deleteReactionRole(guild: Guild, id: unknown): Promise<void> {
  const now = (await getConfig(guild.id)).reactionRoles.find((r) => r.id === id)
  if (!now) throw new SettingError('That message no longer exists.')
  await saved(guild, prisma.reactionRole.deleteMany({ where: { id: now.id, guildId: guild.id } }))
  await removePanel(guild, now)
}

type Panel = Pick<ReactionRoleConfig, 'id' | 'style' | 'mode' | 'options'>

function roleComponents({ id, style, mode, options }: Panel): ActionRowBuilder<MessageActionRowComponentBuilder>[] {
  if (style === 'reactions') return []
  if (style === 'dropdown') {
    const menu = new StringSelectMenuBuilder()
      .setCustomId(`roles:${id}`)
      .setPlaceholder(mode === 'single' ? 'Choose a role' : 'Choose your roles')
      .setMinValues(0)
      .setMaxValues(mode === 'single' ? 1 : options.length)
      .addOptions(options.map((o) => ({ label: o.label, value: o.roleId, ...(o.emoji ? { emoji: o.emoji } : {}) })))
    return [new ActionRowBuilder<MessageActionRowComponentBuilder>().addComponents(menu)]
  }
  return rowsOf(options.map((o) => {
    const button = new ButtonBuilder().setCustomId(`roles:${id}:${o.roleId}`).setLabel(o.label).setStyle(ButtonStyle.Secondary)
    return o.emoji ? button.setEmoji(o.emoji) : button
  }))
}

/** Buttons, five in a row. */
export const rowsOf = (buttons: ButtonBuilder[]) =>
  Array.from({ length: Math.ceil(buttons.length / 5) }, (_, i) => new ActionRowBuilder<MessageActionRowComponentBuilder>().addComponents(buttons.slice(i * 5, i * 5 + 5)))

const reactionOf = (message: Message, key: string) => message.reactions.cache.find((r) => emojiKey(r.emoji) === key)

async function syncReactions(message: Message, wanted: RoleOption[], had: RoleOption[]) {
  try {
    for (const o of had) if (!wanted.some((w) => w.emojiKey === o.emojiKey)) await reactionOf(message, o.emojiKey)?.remove()
    for (const o of wanted) await message.react(o.emoji)
  } catch (err) {
    console.warn(`Can't add the reactions for roles in ${message.guild?.name}:`, (err as Error).message)
  }
}

/** Give and take roles. Returns what to tell the member. */
async function apply(member: GuildMember, panel: Panel, add: string[], remove: string[]): Promise<string> {
  const has = (id: string) => member.roles.cache.has(id)
  const exists = (id: string) => member.guild.roles.cache.has(id)
  const given = add.filter((id) => !has(id) && exists(id))
  const taken = panel.mode === 'keep' ? [] : remove.filter((id) => has(id) && exists(id))
  try {
    if (given.length) await member.roles.add(given, 'Reaction role')
    if (taken.length) await member.roles.remove(taken, 'Reaction role')
  } catch {
    throw new CommandError("I can't give you that role. Ask an admin to put my role above it.")
  }
  const list = (ids: string[]) => ids.map((id) => `<@&${id}>`).join(', ')
  return [given.length && `You now have ${list(given)}.`, taken.length && `You no longer have ${list(taken)}.`].filter(Boolean).join(' ') || 'Nothing changed.'
}

async function find(guild: Guild, id: string | undefined): Promise<ReactionRoleConfig> {
  const panel = (await getConfig(guild.id)).reactionRoles.find((r) => r.id === Number(id))
  if (!panel) throw new CommandError('These roles are no longer available.')
  return panel
}

/** "roles:<id>:<role>" for a button, "roles:<id>" for a menu. */
export async function onRoleComponent(i: ButtonInteraction | AnySelectMenuInteraction): Promise<void> {
  if (!i.inCachedGuild()) return
  await i.deferReply({ ephemeral: true })
  const [, id, roleId] = i.customId.split(':')
  const panel = await find(i.guild, id)
  const ids = panel.options.map((o) => o.roleId)
  let text: string
  if (i.isButton()) {
    if (!ids.includes(roleId)) throw new CommandError('That role is no longer available.')
    if (i.member.roles.cache.has(roleId)) text = panel.mode === 'keep' ? 'You already have that role.' : await apply(i.member, panel, [], [roleId])
    else text = await apply(i.member, panel, [roleId], panel.mode === 'single' ? ids.filter((r) => r !== roleId) : [])
  } else {
    const chosen = i.values.filter((r) => ids.includes(r))
    text = await apply(i.member, panel, chosen, ids.filter((r) => !chosen.includes(r)))
  }
  await i.editReply({ content: text, allowedMentions: { parse: [] } })
}

export async function onRoleReaction(message: Message | PartialMessage, key: string, user: { id: string; bot?: boolean | null }, added: boolean): Promise<void> {
  const guild = message.guild
  if (!guild || user.id === guild.client.user.id) return
  const panel = (await getConfig(guild.id)).reactionRoles.find((r) => r.messageId === message.id && r.style === 'reactions')
  const option = panel?.options.find((o) => o.emojiKey === key)
  if (!panel || !option) return
  const member = await guild.members.fetch(user.id).catch(() => null)
  if (!member || member.user.bot) return
  const others = panel.mode === 'single' && added ? panel.options.filter((o) => o !== option) : []
  await apply(member, panel, added ? [option.roleId] : [], added ? others.map((o) => o.roleId) : [option.roleId]).catch((err) => console.warn(`Reaction roles in ${guild.name}:`, err.message))
  // So that only the reaction of the role they have is left. Removing one comes back here, for a role they no longer have.
  const full = others.length && message.partial ? await message.fetch().catch(() => null) : (message as Message)
  for (const o of others) await (full && reactionOf(full, o.emojiKey))?.users.remove(user as User).catch(() => null)
}
