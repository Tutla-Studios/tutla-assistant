/** What the autodelete system stores. Also used in the browser, so nothing here may import the bot. */
import type { MessageSpec } from '@/lib/messages/message-spec'

export interface AutoDeleteRule {
  id: number
  name: string
  enabled: boolean
  channelIds: string[]
  swears: boolean
  nonAscii: boolean
  words: string[]
  regex: string | null
  delay: number
  warning: MessageSpec | null
}
