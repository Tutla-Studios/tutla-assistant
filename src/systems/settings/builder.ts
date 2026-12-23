import {
    PermissionFlagsBits,
    type ChannelType,
    type ChatInputCommandInteraction,
    type Guild,
    type SlashCommandSubcommandBuilder,
} from 'discord.js'
import { CommandError } from '@/bot/helpers/errors'

/** A value the user can fix; the message is shown to them. */
export class SettingError extends CommandError {}

/** For when Discord says there is something wrong with a message. */
export const refused = (err: unknown, what = 'message') => new SettingError(`Discord didn't accept the ${what}: ${(err as Error).message.slice(0, 200)}`)

export type SettingValue = string | boolean

export interface SettingOption {
  value: string
  label: string
}

/** What the dashboard needs to draw a setting. */
export interface SettingField {
  key: string
  label: string
  description: string
  kind: 'select' | 'toggle' | 'text'
  options: SettingOption[]
  maxLength?: number
}

type SettingChannelType = ChannelType.GuildText | ChannelType.GuildAnnouncement | ChannelType.GuildVoice | ChannelType.GuildForum

type Type =
  | { kind: 'channel'; types: SettingChannelType[]; mustSend: boolean }
  | { kind: 'role' }
  | { kind: 'toggle' }
  | { kind: 'text'; maxLength: number }
  | { kind: 'choice'; choices: SettingOption[] }

/**
 * Defines a server setting once, for both the website's dashboard and the /settings command.
 *
 *   new ServerSettingBuilder('feed_channel')
 *     .setLabel('Feed channel')
 *     .setDescription('Where the Tutla feed is posted')
 *     .channel([ChannelType.GuildText], { mustSend: true })
 */
export class ServerSettingBuilder {
  label = ''
  description = ''
  private type: Type = { kind: 'text', maxLength: 200 }

  /** `key` is stored in the database and is the name of the /settings subcommand. */
  constructor(readonly key: string) {}

  setLabel(label: string) {
    this.label = label
    return this
  }

  /** At most 100 characters, Discord's limit for a subcommand description. */
  setDescription(description: string) {
    this.description = description
    return this
  }

  /** A channel of the server. `mustSend` requires that the bot can post there. */
  channel(types: SettingChannelType[], { mustSend = false } = {}) {
    this.type = { kind: 'channel', types, mustSend }
    return this
  }

  role() {
    this.type = { kind: 'role' }
    return this
  }

  toggle() {
    this.type = { kind: 'toggle' }
    return this
  }

  text(maxLength = 200) {
    this.type = { kind: 'text', maxLength }
    return this
  }

  choice(choices: SettingOption[]) {
    this.type = { kind: 'choice', choices }
    return this
  }

  /** Build the /settings subcommand that changes this setting. */
  toSubcommand(sub: SlashCommandSubcommandBuilder): SlashCommandSubcommandBuilder {
    const { type } = this
    sub.setName(this.key).setDescription(this.description)
    switch (type.kind) {
      case 'channel':
        return sub.addChannelOption((o) => o.setName('value').setDescription(this.label).setRequired(true).addChannelTypes(...type.types))
      case 'role':
        return sub.addRoleOption((o) => o.setName('value').setDescription(this.label).setRequired(true))
      case 'toggle':
        return sub.addBooleanOption((o) => o.setName('value').setDescription(this.label).setRequired(true))
      case 'text':
        return sub.addStringOption((o) => o.setName('value').setDescription(this.label).setRequired(true).setMaxLength(type.maxLength))
      case 'choice':
        return sub.addStringOption((o) =>
          o.setName('value').setDescription(this.label).setRequired(true).addChoices(...type.choices.map((c) => ({ name: c.label, value: c.value }))),
        )
    }
  }

  /** The raw value of the subcommand's option, for `parse`. */
  fromCommand(ctx: ChatInputCommandInteraction): unknown {
    return ctx.options.get('value', true).value
  }

  /** Check a value from the dashboard or a command. Throws SettingError when it can't be used. */
  async parse(raw: unknown, guild: Guild): Promise<SettingValue> {
    const { type } = this
    if (type.kind === 'toggle') {
      if (typeof raw !== 'boolean') throw new SettingError('Choose on or off.')
      return raw
    }
    if (typeof raw !== 'string') throw new SettingError('Choose a value.')
    switch (type.kind) {
      case 'channel': {
        const channel = guild.channels.cache.get(raw)
        if (!channel || !(type.types as ChannelType[]).includes(channel.type)) throw new SettingError('That channel is not in this server, or is the wrong type.')
        if (type.mustSend) {
          const me = guild.members.me ?? (await guild.members.fetchMe())
          const needed = [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.EmbedLinks]
          if (!channel.permissionsFor(me).has(needed)) {
            throw new SettingError(`Tutla Assistant can't post in #${channel.name}. Let it view the channel, send messages and embed links there.`)
          }
        }
        return raw
      }
      case 'role':
        if (!guild.roles.cache.has(raw) || raw === guild.id) throw new SettingError('That role is not in this server.')
        return raw
      case 'choice':
        if (!type.choices.some((c) => c.value === raw)) throw new SettingError('That is not one of the choices.')
        return raw
      case 'text': {
        const text = raw.trim()
        if (!text) throw new SettingError('Enter some text.')
        if (text.length > type.maxLength) throw new SettingError(`Use at most ${type.maxLength} characters.`)
        return text
      }
    }
  }

  /** The value as shown in a Discord message. */
  display(value: SettingValue): string {
    switch (this.type.kind) {
      case 'channel': return `<#${value}>`
      case 'role': return `<@&${value}>`
      case 'toggle': return value ? 'On' : 'Off'
      case 'choice': return this.type.choices.find((c) => c.value === value)?.label ?? String(value)
      case 'text': return String(value)
    }
  }

  toField(guild: Guild): SettingField {
    const { type } = this
    const base = { key: this.key, label: this.label, description: this.description, options: [] as SettingOption[] }
    switch (type.kind) {
      case 'channel': {
        const options = [...guild.channels.cache.values()]
          .filter((c) => (type.types as ChannelType[]).includes(c.type) && !c.isThread())
          .sort((a, b) => ('rawPosition' in a ? a.rawPosition : 0) - ('rawPosition' in b ? b.rawPosition : 0))
          .map((c) => ({ value: c.id, label: `#${c.name}${c.parent ? ` (${c.parent.name})` : ''}` }))
        return { ...base, kind: 'select', options }
      }
      case 'role': {
        const options = [...guild.roles.cache.values()]
          .filter((r) => r.id !== guild.id)
          .sort((a, b) => b.position - a.position)
          .map((r) => ({ value: r.id, label: `@${r.name}` }))
        return { ...base, kind: 'select', options }
      }
      case 'choice': return { ...base, kind: 'select', options: type.choices }
      case 'toggle': return { ...base, kind: 'toggle' }
      case 'text': return { ...base, kind: 'text', maxLength: type.maxLength }
    }
  }
}
