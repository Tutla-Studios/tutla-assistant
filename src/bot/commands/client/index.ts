import type { Command } from '@/bot/commands/types'
import * as changelog from './changelog'
import * as connect from './connect'
import * as dashboard from './dashboard'
import * as dm from './dm'
import * as premium from './premium'
import * as reload from './reload'
import * as report from './report'
import * as say from './say'
import * as subscribe from './subscribe'
import * as suggest from './suggest'
import * as tracker from './tracker'
import * as tutla from './tutla'
import * as version from './version'

export const commands: [string, Command][] = [
  [changelog.data.name, changelog],
  [connect.data.name, connect],
  [dashboard.data.name, dashboard],
  [dm.data.name, dm],
  [premium.data.name, premium],
  [reload.data.name, reload],
  [report.data.name, report],
  [say.data.name, say],
  [subscribe.data.name, subscribe],
  [suggest.data.name, suggest],
  [tracker.data.name, tracker],
  [tutla.data.name, tutla],
  [version.data.name, version],
]
