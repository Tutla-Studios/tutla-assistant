/** Changes from the dashboard and from commands, so nothing given to these functions is trusted. They throw SettingError for what the user can fix. */
import type { Guild } from 'discord.js'
import { Prisma } from '@/generated/prisma/client'
import { prisma } from '@/lib/database/prisma'
import { embedMessage, type MessageSpec, textMessage } from '@/lib/messages/message-spec'
import { SettingError } from '@/systems/settings/builder'
import { getConfig } from '@/systems/shared/config'
import { json, object, postable, saved } from '@/systems/shared/input'
import { parseSpec } from '@/systems/shared/messages'
import type { GreetingConfig, GreetingKind } from './types'

export const DEFAULT_GREETING: Record<GreetingKind, MessageSpec> = {
  welcome: embedMessage(
    { title: 'Welcome to ${server.name}!', description: 'Hi ${user.mention}, good to have you here. You are member number ${server.memberCount}.', thumbnail: '${user.avatar}' },
    '${user.mention}',
  ),
  leave: textMessage('**${user.name}** (${user.username}) has left the server. We are now ${server.memberCount} members.'),
}

export async function saveGreeting(guild: Guild, kind: unknown, raw: unknown): Promise<GreetingConfig> {
  if (kind !== 'welcome' && kind !== 'leave') throw new SettingError('Choose welcome or leave.')
  const input = object(raw)
  const now = (await getConfig(guild.id)).greetings[kind]
  const next: GreetingConfig = now ?? { enabled: true, channelId: null, message: DEFAULT_GREETING[kind], dm: null, bots: false }
  const merged: GreetingConfig = { ...next }

  if ('enabled' in input) merged.enabled = input.enabled === true
  if ('bots' in input) merged.bots = input.bots === true
  if ('channelId' in input) merged.channelId = input.channelId ? (input.channelId === next.channelId ? next.channelId : postable(guild, input.channelId).id) : null
  if ('message' in input) merged.message = parseSpec(input.message, kind)
  if (kind === 'welcome' && 'dm' in input) merged.dm = input.dm ? parseSpec(input.dm, kind) : null
  const data = { ...merged, message: json(merged.message), dm: merged.dm ? json(merged.dm) : Prisma.DbNull }
  await saved(guild, prisma.serverGreeting.upsert({ where: { guildId_kind: { guildId: guild.id, kind } }, update: data, create: { guildId: guild.id, kind, ...data } }))
  return merged
}
