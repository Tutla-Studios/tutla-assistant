import { defineCommand, slash } from '@/bot/command'
import { pick } from '@/bot/helpers/random'
import { rizzLines } from './scraped'
import { replyWith } from '@/bot/helpers/replies'

export default defineCommand({
  category: 'Fun',
  help: 'Delivers a random pickup line.',
  example: '/rizz',
  data: slash('rizz', 'Pickup lines uwu~s'),

  execute: replyWith(async () => pick(await rizzLines())),
})
