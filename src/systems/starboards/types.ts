/** What the starboards system stores. Also used in the browser, so nothing here may import the bot. */
import type { MessageSpec } from '@/lib/messages/message-spec'

export type StarboardMode = 'board' | 'log'

export interface StarboardConfig {
  id: number
  channelId: string
  emojiKey: string
  emoji: string
  threshold: number
  mode: StarboardMode
  size: number
  message: MessageSpec
  entry: string
  selfStar: boolean
  enabled: boolean
  messageId: string | null
}
