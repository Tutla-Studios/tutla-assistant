import { defineCommand, slash } from '@/bot/command'
import { fetchJson } from '@/bot/helpers/http'
import { pick } from '@/bot/helpers/random'
import { FACTS } from './data'

export default defineCommand({
  category: 'Fun',
  help: 'A random fact, or a cat fact with "about: Cats" (this used to be /catfact).',
  example: '/fact about: Cats',
  data: slash('fact', 'Get a random fact').addStringOption((o) =>
    o
      .setName('about')
      .setDescription('What the fact is about (default: anything)')
      .addChoices({ name: 'Anything', value: 'any' }, { name: 'Cats', value: 'cat' }),
  ),

  async execute(ctx) {
    if (ctx.options.getString('about') === 'cat') {
      await ctx.reply((await fetchJson<{ fact: string }>('https://catfact.ninja/fact')).fact)
      return
    }
    await ctx.reply(`Did you know? ${pick(FACTS)}`)
  },
})
