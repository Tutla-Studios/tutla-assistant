import type { Command } from '@/bot/commands/types'
import * as autoresponder from './autoresponder'
import * as embed from './embed'
import * as giveaway from './giveaway'
import * as greeting from './greeting'
import * as leaderboard from './leaderboard'
import * as level from './level'
import * as logging from './logging'
import * as starboard from './starboard'
import * as xp from './xp'

export const commands: [string, Command][] = [
  [autoresponder.data.name, autoresponder],
  [embed.data.name, embed],
  [giveaway.data.name, giveaway],
  [greeting.data.name, greeting],
  [leaderboard.data.name, leaderboard],
  [level.data.name, level],
  [logging.data.name, logging],
  [starboard.data.name, starboard],
  [xp.data.name, xp],
]
