import { defineCommand, slash } from '@/bot/command'
import { replyWith } from '@/bot/helpers/replies'

export default defineCommand({
  category: 'Fun',
  help: 'Replies "lmao".',
  skipChecks: true,
  data: slash('l', 'LMAO'),

  execute: replyWith(() => 'lmao'),
})
