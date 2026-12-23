/** What the tickets system stores. Also used in the browser, so nothing here may import the bot. */
import type { MessageSpec } from '@/lib/messages/message-spec'

export interface TicketOption {
  label: string
  description: string
  emoji: string
}

export interface TicketPanelConfig {
  id: number
  name: string
  enabled: boolean
  channelId: string
  message: MessageSpec
  style: 'dropdown' | 'buttons'
  options: TicketOption[]
  kind: 'thread' | 'channel'
  categoryId: string | null
  staffRoleIds: string[]
  pingStaff: boolean
  askReason: boolean
  openMessage: MessageSpec
  limit: number
  transcriptChannelId: string | null
  messageId: string | null
}
