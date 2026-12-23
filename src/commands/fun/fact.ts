import { defineCommand, slash } from '@/bot/command'
import { pick } from '@/bot/helpers/random'
import { FACTS } from './data'
import { replyWith } from '@/bot/helpers/replies'

export default defineCommand({
  category: 'Fun',
  data: slash('fact', 'Get a random fact'),

  execute: replyWith(() => `Did you know? ${pick(FACTS)}`),
})
