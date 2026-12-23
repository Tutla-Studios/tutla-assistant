/** What the automessages system stores. Also used in the browser, so nothing here may import the bot. */
import type { MessageSpec } from '@/lib/messages/message-spec'

export interface AutoMessageConfig {
  id: number
  name: string
  enabled: boolean
  channelId: string
  message: MessageSpec
  minutes: number
  replace: boolean
  skipQuiet: boolean
}
