/** Changes from the dashboard and from commands, so nothing given to these functions is trusted. They throw SettingError for what the user can fix. */
import type { Guild } from 'discord.js'
import { prisma } from '@/lib/database/prisma'
import { SettingError } from '@/systems/settings/builder'
import { getConfig } from '@/systems/shared/config'
import { json, object, postable, saved, strings } from '@/systems/shared/input'
import { findLogEvent, LOG_EVENTS } from './events'
import { type LoggingConfig, NO_LOGGING } from './types'

export async function saveLogging(guild: Guild, raw: unknown): Promise<LoggingConfig> {
  const input = object(raw)
  const now = (await getConfig(guild.id)).logging
  const next: LoggingConfig = { ...NO_LOGGING, ...now }

  // Channels that were already chosen may have been deleted since. Only check the new ones.
  if ('channelId' in input) next.channelId = input.channelId ? (input.channelId === now.channelId ? now.channelId : postable(guild, input.channelId).id) : null
  if ('largeAvatars' in input) next.largeAvatars = input.largeAvatars === true
  if ('ignoredChannels' in input) {
    next.ignoredChannels = strings(input.ignoredChannels, 100).filter((id) => guild.channels.cache.has(id))
  }
  if ('events' in input) {
    next.events = {}
    for (const [key, value] of Object.entries(object(input.events))) {
      const event = findLogEvent(key)
      if (!event || typeof value !== 'string') throw new SettingError('Unknown event.')
      if (value === (event.noisy ? 'off' : 'on')) continue // the default
      next.events[key] = value === 'on' || value === 'off' || value === now.events[key] ? value : postable(guild, value, `channel for "${event.label}"`).id
    }
  }
  const data = { ...next, events: json(next.events), ignoredChannels: json(next.ignoredChannels) }
  await saved(guild, prisma.serverLogging.upsert({ where: { guildId: guild.id }, update: data, create: { guildId: guild.id, ...data } }))
  return next
}

/** Change one event, or all of them. */
export async function setLogEvent(guild: Guild, key: string, setting: string): Promise<void> {
  const { events } = (await getConfig(guild.id)).logging
  const changed = key === 'all' ? Object.fromEntries(LOG_EVENTS.map((e) => [e.key, setting])) : { ...events, [key]: setting }
  await saveLogging(guild, { events: changed })
}
