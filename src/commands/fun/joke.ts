import { defineCommand, slash } from '@/bot/command'
import { fetchJson } from '@/bot/helpers/http'
import { pick } from '@/bot/helpers/random'
import { wait } from '@/bot/helpers/timing'

export default defineCommand({
  category: 'Fun',
  data: slash('joke', 'Get a random joke'),

  async execute(ctx) {
    const joke = await fetchJson<any>(pick(['https://v2.jokeapi.dev/joke/Dark', 'https://v2.jokeapi.dev/joke/Misc']))
    if (joke.joke) {
      await ctx.reply(joke.joke)
      return
    }
    await ctx.reply(joke.setup)
    await wait(5000)
    await ctx.followUp(joke.delivery)
  },
})
