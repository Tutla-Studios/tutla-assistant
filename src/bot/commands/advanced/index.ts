import type { Command } from '@/bot/commands/types'
import * as admin from './admin'
import * as create from './create'
import * as game from './game'
import * as studio from './studio'
import * as player from './player'
import * as list from './list'
import * as panel from './panel'
import * as settings from './settings'

export const commands: [string, Command][] = [
  [admin.data.name, admin],
  [create.data.name, create],
  [game.data.name, game],
  [studio.data.name, studio],
  [player.data.name, player],
  [list.data.name, list],
  [panel.data.name, panel],
  [settings.data.name, settings],
]
