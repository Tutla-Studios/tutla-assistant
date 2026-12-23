import { defineCommand, slash } from '@/bot/command'
import { fetchJson } from '@/bot/helpers/http'
import { replyWith } from '@/bot/helpers/replies'

export default defineCommand({
  category: 'Fun',
  data: slash('kanye', 'Get a Kanye West quote'),

  execute: replyWith(async () => (await fetchJson<{ quote: string }>('https://api.kanye.rest')).quote),
})
