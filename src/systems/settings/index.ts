/** Every server setting. Adding one here adds it to the dashboard and to /settings. */
import { ChannelType } from 'discord.js'
import { ServerSettingBuilder } from './builder'

export const FEED_CHANNEL = 'feed_channel'
export const PREFIX = 'prefix'
/** When a server hasn't chosen one. */
export const DEFAULT_PREFIX = '!!'

export const serverSettings: readonly ServerSettingBuilder[] = [
  new ServerSettingBuilder(FEED_CHANNEL)
    .setLabel('Feed channel')
    .setDescription('Where the Tutla feed is posted: announcements and the question of the day.')
    .channel([ChannelType.GuildText, ChannelType.GuildAnnouncement], { mustSend: true }),
  new ServerSettingBuilder(PREFIX)
    .setLabel('Prefix')
    .setDescription(`What text commands start with, as in ${DEFAULT_PREFIX}warn. ${DEFAULT_PREFIX} when not set.`)
    .text(5),
]
