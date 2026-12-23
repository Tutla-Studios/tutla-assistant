import { defineCommand, slash } from '@/bot/command'
import { fetchJson } from '@/bot/helpers/http'
import { replyWith } from '@/bot/helpers/replies'

export default defineCommand({
  category: 'Fun',
  data: slash('advice', 'Get random advice'),

  execute: replyWith(async () => (await fetchJson<{ slip: { advice: string } }>('https://api.adviceslip.com/advice')).slip.advice),
})
