/** Checks shared by everything that saves what was set up for a server. They throw SettingError for what the user can fix. */
import { ChannelType, PermissionFlagsBits, type Guild, type GuildTextBasedChannel } from 'discord.js'
import type { Prisma } from '@/generated/prisma/client'
import { SettingError } from '@/systems/settings/builder'
import { dropConfig, emojiKey } from './config'

export const POSTABLE = [ChannelType.GuildText, ChannelType.GuildAnnouncement, ChannelType.GuildVoice] as const

/** Who is making a change. */
export interface Editor {
  premium: boolean
  /** Manages the Discord server themselves, instead of only being on its team. */
  admin: boolean
  /** Only staff, not on the team: staff permissions decide what they may do. */
  staff?: boolean
}

/** A channel of the server the bot can post embeds in. */
export function postable(guild: Guild, raw: unknown, what = 'channel'): GuildTextBasedChannel {
  const channel = typeof raw === 'string' ? guild.channels.cache.get(raw) : undefined
  if (!channel || !(POSTABLE as readonly ChannelType[]).includes(channel.type)) throw new SettingError(`Choose a ${what} in this server.`)
  const me = guild.members.me
  if (!me || !channel.permissionsFor(me).has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.EmbedLinks])) {
    throw new SettingError(`Tutla Assistant can't post in #${channel.name}. Let it view the channel, send messages and embed links there.`)
  }
  return channel as GuildTextBasedChannel
}

/** A channel that may also be left out. One that was chosen before isn't checked again: it may have been deleted since. */
export const maybePostable = (guild: Guild, raw: unknown, before: string | null | undefined, what?: string): string | null =>
  raw ? (raw === before ? (before as string) : postable(guild, raw, what).id) : null

export const object = (raw: unknown) => (raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {})

export const objects = (raw: unknown, max: number, what: string): Record<string, unknown>[] => {
  const list = Array.isArray(raw) ? raw : []
  if (list.length > max) throw new SettingError(`Use at most ${max} ${what}.`)
  return list.map(object)
}

export const strings = (raw: unknown, max: number): string[] => {
  const list = Array.isArray(raw) ? [...new Set(raw.filter((x): x is string => typeof x === 'string'))] : []
  if (list.length > max) throw new SettingError(`Choose at most ${max}.`)
  return list
}

export const whole = (raw: unknown, min: number, max: number, name: string): number => {
  const n = typeof raw === 'string' && raw.trim() ? Number(raw) : raw
  if (typeof n !== 'number' || !Number.isInteger(n) || n < min || n > max) throw new SettingError(`${name} has to be a whole number from ${min} to ${max.toLocaleString('en')}.`)
  return n
}

export const line = (raw: unknown, min: number, max: number, name: string): string => {
  const t = typeof raw === 'string' ? raw.trim().replace(/\s+/g, ' ') : ''
  if (t.length < min || t.length > max) throw new SettingError(min ? `${name} has to be ${min} to ${max} characters.` : `${name} can be at most ${max} characters.`)
  return t
}

export const oneOf = <T extends string>(raw: unknown, choices: readonly T[], problem: string): T => {
  if (!choices.includes(raw as T)) throw new SettingError(problem)
  return raw as T
}

/** Words or phrases to look for. */
export const phrases = (raw: unknown): string[] => [...new Set(strings(raw, 200).map((w) => line(w, 0, 100, 'A word').toLowerCase()).filter(Boolean))]

export const json = (value: unknown) => value as Prisma.InputJsonValue

/** Save, then let the bot see the change. */
export async function saved<T>(guild: Guild, write: Promise<T>): Promise<T> {
  const result = await write
  dropConfig(guild.id)
  return result
}

export const knownRoles = (guild: Guild, raw: unknown, max = 25) => strings(raw, max).filter((id) => id !== guild.id && guild.roles.cache.has(id))

const POWERFUL = [
  PermissionFlagsBits.Administrator, PermissionFlagsBits.ManageGuild, PermissionFlagsBits.ManageRoles, PermissionFlagsBits.BanMembers, PermissionFlagsBits.KickMembers,
  PermissionFlagsBits.ManageChannels, PermissionFlagsBits.ManageWebhooks, PermissionFlagsBits.ModerateMembers, PermissionFlagsBits.ManageMessages, PermissionFlagsBits.MentionEveryone,
]

/**
 * Roles the bot will give to members. `before` has the ones that were already chosen, which aren't checked
 * again. Without the check on permissions, people on the dashboard could make themselves an admin.
 */
export function giveable(guild: Guild, raw: unknown, before: readonly string[], { max = 10, powerful = false }: { max?: number; powerful?: boolean } = {}): string[] {
  const ids = strings(raw, max)
  for (const id of ids.filter((id) => !before.includes(id))) {
    const role = guild.roles.cache.get(id)
    if (!role || role.id === guild.id || role.managed) throw new SettingError("One of those roles can't be given to members.")
    if (!role.editable) throw new SettingError(`Tutla Assistant can't give @${role.name}. Let it manage roles, and put its own role above that one.`)
    if (!powerful && role.permissions.any(POWERFUL)) throw new SettingError(`@${role.name} can moderate the server, so it can't be given out here.`)
  }
  return ids
}

const EMOJI = new RegExp('^\\p{RGI_Emoji}$', 'v')

/** A standard emoji, one of the server's as "<:name:id>", or the name of one. */
export function parseEmoji(guild: Guild, raw: unknown): { emoji: string; emojiKey: string } {
  const t = typeof raw === 'string' ? raw.trim() : ''
  const id = t.match(/^<a?:\w+:(\d+)>$/)?.[1]
  const custom = guild.emojis.cache.find((e) => e.id === (id ?? t) || e.name === t.replace(/^:|:$/g, ''))
  if (custom) return { emoji: custom.toString(), emojiKey: custom.id }
  if (id) throw new SettingError('That emoji is from another server. Use a standard one, or one of this server.')
  if (!EMOJI.test(t) && !EMOJI.test(`${t}️`)) throw new SettingError("Choose one emoji, like ⭐, or write the name of one of this server's emojis.")
  return { emoji: t, emojiKey: emojiKey({ id: null, name: t }) }
}

export const maybeEmoji = (guild: Guild, raw: unknown) => (typeof raw === 'string' && raw.trim() ? parseEmoji(guild, raw) : { emoji: '', emojiKey: '' })
