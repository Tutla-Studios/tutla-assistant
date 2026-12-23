import { defineCommand, slash } from '@/bot/command'
import { loadQotd } from '@/bot/daily'
import { hidden } from '@/bot/helpers/replies'

export default defineCommand({
  category: 'Bot',
  help: "Refreshes the bot's cached data, such as the question of the day.",
  premium: true,
  data: slash('reload', 'Reload the bot data'),

  async execute(ctx) {
    // Premium/ban status is read live from the DB now; this refreshes the cached question of the day.
    await loadQotd()
    await ctx.reply(hidden('Reloaded bot data.'))
  },
})
