import { defineCommand, slash } from '@/bot/command'
import { replyWith } from '@/bot/helpers/replies'

export default defineCommand({
  category: 'Fun',
  help: 'Declares the chat dead, with a timestamp.',
  data: slash('chatded', 'Show current time with chat ded message'),

  execute: replyWith(() => `Chat ded - \`${new Date().toISOString().replace('T', ' ').slice(0, 19)} UTC\``),
})
