import { defineCommand, slash } from '@/bot/command'
import { fetchBuffer } from '@/bot/helpers/http'
import { randInt } from '@/bot/helpers/random'
import { file, hidden } from '@/bot/helpers/replies'

export default defineCommand({
  category: 'Fun',
  help: 'Posts a random picture of a "furry" (a real fox).',
  data: slash('furry', 'Get a random furry/fox picture'),

  async execute(ctx) {
    await ctx.reply(hidden('Getting furry pic...'))
    const buf = await fetchBuffer(`https://randomfox.ca/images/${randInt(1, 123)}.jpg`)
    await ctx.followUp({
      content: 'Furry Pic\n:warning: REAL FURRY :warning:\n-# Click To see:',
      files: [file(buf, 'fox.jpg').setSpoiler(true)],
    })
  },
})
