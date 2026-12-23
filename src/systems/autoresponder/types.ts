/** What the autoresponder system stores. Also used in the browser, so nothing here may import the bot. */
import type { MessageSpec } from '@/lib/messages/message-spec'

export type MatchKind = 'contains' | 'word' | 'starts' | 'exact' | 'regex'

export interface AutoResponseConfig {
  id: number
  trigger: string
  match: MatchKind
  message: MessageSpec
  reply: boolean
  deleteTrigger: boolean
  cooldown: number
  channelIds: string[]
  enabled: boolean
}
