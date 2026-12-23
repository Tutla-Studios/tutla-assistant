import { defineCommand, slash } from '@/bot/command'
import { pick } from '@/bot/helpers/random'
import { showerThoughts } from './scraped'
import { replyWith } from '@/bot/helpers/replies'

export default defineCommand({
  category: 'Fun',
  data: slash('showerthought', 'Get a random shower thought'),

  execute: replyWith(async () => pick(await showerThoughts())),
})
