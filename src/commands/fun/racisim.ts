import { defineCommand, slash } from '@/bot/command'
import { replyWith } from '@/bot/helpers/replies'

export default defineCommand({
  category: 'Fun',
  help: 'Jokingly calls out whoever ran the command.',
  data: slash('racisim', 'Call out attempted racism'),

  execute: replyWith((ctx) => `${ctx.user} bro really tried being racist`),
})
