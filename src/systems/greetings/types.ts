/** What the greetings system stores. Also used in the browser, so nothing here may import the bot. */
import type { MessageSpec } from '@/lib/messages/message-spec'

export type GreetingKind = 'welcome' | 'leave'

export interface GreetingConfig {
  enabled: boolean
  channelId: string | null
  message: MessageSpec
  dm: MessageSpec | null
  bots: boolean
}
