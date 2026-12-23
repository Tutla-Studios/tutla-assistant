/** Saved embeds, and sending them. Nothing given to these functions is trusted. They throw SettingError for what the user can fix. */
import type { Guild } from 'discord.js'
import { prisma } from '@/lib/database/prisma'
import type { MessageSpec } from '@/lib/messages/message-spec'
import { CONTEXTS } from '@/lib/messages/template'
import { SettingError } from '@/systems/settings/builder'
import { json, postable } from '@/systems/shared/input'
import { buildMessage, channelValues, parseSpec, serverValues } from '@/systems/shared/messages'

export const MAX_EMBEDS = 50

export interface SavedEmbedEntry {
  id: number
  name: string
  message: MessageSpec
}

export async function listEmbeds(guildId: string): Promise<SavedEmbedEntry[]> {
  const rows = await prisma.savedEmbed.findMany({ where: { guildId }, orderBy: { name: 'asc' }, select: { id: true, name: true, message: true } })
  return rows as unknown as SavedEmbedEntry[]
}

/** Save a message under a name. Replaces the one that has the name already. */
export async function saveEmbed(guild: Guild, rawName: unknown, raw: unknown): Promise<SavedEmbedEntry> {
  const name = typeof rawName === 'string' ? rawName.trim() : ''
  if (!name || name.length > 60) throw new SettingError('The name has to be 1 to 60 characters.')
  const message = parseSpec(raw, 'embed')
  const where = { guildId_name: { guildId: guild.id, name } }
  if (!(await prisma.savedEmbed.findUnique({ where })) && (await prisma.savedEmbed.count({ where: { guildId: guild.id } })) >= MAX_EMBEDS) {
    throw new SettingError(`A server can have at most ${MAX_EMBEDS} saved embeds.`)
  }
  const row = await prisma.savedEmbed.upsert({ where, update: { message: json(message) }, create: { guildId: guild.id, name, message: json(message) } })
  return { id: row.id, name, message }
}

export async function deleteEmbed(guild: Guild, id: unknown): Promise<void> {
  if (typeof id !== 'number') throw new SettingError('Unknown embed.')
  await prisma.savedEmbed.deleteMany({ where: { id, guildId: guild.id } })
}

/** Post a message. `sender` fills in ${user…}. Returns the link to it. */
export async function sendEmbed(guild: Guild, channelId: unknown, raw: unknown, { sender = {}, everyone = false }: { sender?: Record<string, string>; everyone?: boolean } = {}): Promise<string> {
  const channel = postable(guild, channelId)
  const spec = parseSpec(raw, 'embed')
  // Someone on the team may not be in the server, or on Discord at all. Then those variables are empty.
  const nothing = Object.fromEntries(CONTEXTS.embed.map((v) => [v.name, '']))
  const message = await channel
    .send(buildMessage(spec, { ...nothing, ...serverValues(guild), ...channelValues(channel), ...sender }, { everyone, ping: [...spec.content.matchAll(/<@!?(\d+)>/g)].map((m) => m[1]).slice(0, 100) }))
    .catch((err: Error) => {
      throw new SettingError(`Discord didn't accept the message: ${err.message.slice(0, 200)}`)
    })
  return message.url
}
