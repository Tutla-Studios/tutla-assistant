/** Support messages, for the dashboard too. Nothing here may import the bot. */
import { embedMessage, type MessageSpec } from '@/lib/messages/message-spec'

export interface SupportTopicView {
  id: number
  name: string
  aliases: string[]
  description: string
  message: MessageSpec
  hidden: boolean
  roleIds: string[]
  everyone: boolean
  deleteCommand: boolean
  uses: number
}

export const BLANK_TOPIC: Omit<SupportTopicView, 'id' | 'uses'> = {
  name: '',
  aliases: [],
  description: '',
  message: embedMessage({ title: 'Rules', description: '${user.mention}, please read the rules in ${server.name}.' }),
  hidden: false,
  roleIds: [],
  everyone: false,
  deleteCommand: true,
}

export const MAX_TOPICS = 100
