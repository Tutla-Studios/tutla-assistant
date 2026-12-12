import type { Command } from '@/bot/commands/types'
import * as autoresponder from './autoresponder'
import * as embed from './embed'
import * as greeting from './greeting'
import * as logging from './logging'
import * as starboard from './starboard'

export const commands: [string, Command][] = [
  [autoresponder.data.name, autoresponder],
  [embed.data.name, embed],
  [greeting.data.name, greeting],
  [logging.data.name, logging],
  [starboard.data.name, starboard],
]
