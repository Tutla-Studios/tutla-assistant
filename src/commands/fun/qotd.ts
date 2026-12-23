import { defineCommand, slash } from '@/bot/command'
import { state } from '@/bot/state'
import { replyWith } from '@/bot/helpers/replies'

export default defineCommand({
  category: 'Fun',
  help: 'Shows the question of the day.',
  data: slash('qotd', 'Get the question of the day'),

  execute: replyWith(() => state.qotd || 'No question of the day has been set yet.'),
})
