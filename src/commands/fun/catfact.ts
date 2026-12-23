import { defineCommand, slash } from '@/bot/command'
import { fetchJson } from '@/bot/helpers/http'
import { replyWith } from '@/bot/helpers/replies'

export default defineCommand({
  category: 'Fun',
  data: slash('catfact', 'Get a random cat fact'),

  execute: replyWith(async () => (await fetchJson<{ fact: string }>('https://catfact.ninja/fact')).fact),
})
