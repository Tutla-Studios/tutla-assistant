/** What the roles system stores. Also used in the browser, so nothing here may import the bot. */
import type { MessageSpec } from '@/lib/messages/message-spec'

export interface AutoRoleConfig {
  roleIds: string[]
  botRoleIds: string[]
}

export interface RoleOption {
  roleId: string
  label: string
  emoji: string
  emojiKey: string
}

export interface ReactionRoleConfig {
  id: number
  name: string
  channelId: string
  message: MessageSpec
  style: 'buttons' | 'dropdown' | 'reactions'
  mode: 'toggle' | 'single' | 'keep'
  options: RoleOption[]
  messageId: string | null
}
