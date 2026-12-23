/** What the logging system stores. Also used in the browser, so nothing here may import the bot. */
import type { EventSetting } from './events'

export interface LoggingConfig {
  channelId: string | null
  events: Record<string, EventSetting>
  ignoredChannels: string[]
  largeAvatars: boolean
}

export const NO_LOGGING: LoggingConfig = { channelId: null, events: {}, ignoredChannels: [], largeAvatars: false }
