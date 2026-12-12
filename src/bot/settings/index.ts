/** Every server setting. Adding one here adds it to the dashboard and to /settings. */
import { ChannelType } from 'discord.js'
import { ServerSettingBuilder } from './builder'

export const FEED_CHANNEL = 'feed_channel'

export const serverSettings: readonly ServerSettingBuilder[] = [
  new ServerSettingBuilder(FEED_CHANNEL)
    .setLabel('Feed channel')
    .setDescription('Where the Tutla feed is posted: announcements and the question of the day.')
    .channel([ChannelType.GuildText, ChannelType.GuildAnnouncement], { mustSend: true }),
]
