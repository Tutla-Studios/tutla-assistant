import {
    GatewayIntentBits
} from 'discord.js'
import { CommandError } from '@/bot/helpers/errors'
import { fetchBuffer } from '@/bot/helpers/http'
import { searchCommons, WIKI_HEADERS } from '@/bot/helpers/wikimedia'
import { pick, randInt } from '@/bot/helpers/random'
import { cached } from '@/lib/database/redis'
import { defineCommand, slash, named } from '@/bot/command'
import { file } from '@/bot/helpers/replies'
import { playBet } from '@/systems/economy/bet'

const PFP_STYLES = ['adventurer', 'avataaars', 'bottts', 'fun-emoji', 'lorelei', 'micah', 'notionists', 'open-peeps', 'personas', 'pixel-art', 'thumbs'] as const

/** Photos of burgers on Wikimedia Commons. */
function burgers(): Promise<string[]> {
  return cached('random:burgers', 24 * 60 * 60, async () => {
    const files = await searchCommons('hamburger cheeseburger incategory:"Hamburgers|Cheeseburgers|Hamburgers in the United States" filemime:image/jpeg', 100, 800)
    const urls = files.flatMap((f) => f.imageinfo?.[0]?.thumburl ?? [])
    if (!urls.length) throw new CommandError('All out of burgers. Try again in a minute.')
    return urls
  })
}

export default defineCommand({
  category: 'Tools',
  help: 'Picks something at random: a number, a coin flip you can bet coins on (a win pays double), a server member, an image, a profile picture or a burger.',
  example: '/random type: Coin flip coins: 50',
  data: slash('random', 'Random choice')
    .addStringOption((opt) =>
      opt
        .setName('type')
        .setDescription('Select random type')
        .setRequired(true)
        .addChoices(
          { name: 'Number', value: 'number' },
          { name: 'Coin flip', value: 'coin' },
          { name: 'User', value: 'user' },
          { name: 'Image', value: 'image' },
          { name: 'ProfilePicture', value: 'pfp' },
          { name: 'Burger', value: 'burger' },
        ),
    )
    .addIntegerOption(named('range_start', 'Range start (number type only)'))
    .addIntegerOption(named('range_end', 'Range end (number type only)'))
    .addBooleanOption(named('mention', 'Mention the user (user type only)'))
    .addIntegerOption(named('coins', 'Coins to bet (coin flip only)', { min: 1 })),

  async execute(ctx) {
    const type = ctx.options.getString('type', true)

    if (type === 'coin') {
      const flip = () => (Math.random() < 0.5 ? 'Heads' : 'Tails')
      await playBet(ctx, { roll: flip, plain: (r) => r, won: (r) => `You got ${r}`, lost: (r) => `You rolled ${r}`, pays: 2 })
      return
    }

    if (type === 'number') {
      const start = ctx.options.getInteger('range_start') ?? 0
      const end = ctx.options.getInteger('range_end') ?? 100
      await ctx.reply(`Selected: ${Math.floor(Math.random() * (end - start + 1)) + start}`)
      return
    }

    if (type === 'user') {
      if (!ctx.guild) {
        await ctx.reply('Guild not found.')
        return
      }
      if (!ctx.client.options.intents.has(GatewayIntentBits.GuildMembers)) {
        throw new CommandError("I can't list this server's members (the Server Members intent is off).")
      }
      await ctx.deferReply()
      const members = await ctx.guild.members.fetch({ time: 20_000 })
      const arr = [...members.values()].filter((m) => !m.user.bot)
      if (!arr.length) {
        await ctx.followUp('No members in guild')
        return
      }
      const picked = pick(arr)
      const mention = ctx.options.getBoolean('mention') ?? false
      await ctx.followUp(`Selected: ${mention ? picked.toString() : picked.user.username}`)
      return
    }

    if (type === 'image') {
      await ctx.deferReply()
      const buf = await fetchBuffer('https://picsum.photos/512/512')
      await ctx.followUp({ content: 'Random Image:', files: [file(buf, 'image.jpg')] })
      return
    }

    if (type === 'pfp') {
      await ctx.deferReply()
      const buf = await fetchBuffer(`https://api.dicebear.com/9.x/${pick(PFP_STYLES)}/png?size=256&backgroundType=gradientLinear&backgroundColor=b6e3f4,c0aede,d1d4f9,ffd5dc,ffdfbf&seed=${randInt(1, 1e9)}`)
      await ctx.followUp({ content: 'Random PFP:', files: [file(buf, 'pfp.png')] })
      return
    }

    if (type === 'burger') {
      await ctx.deferReply()
      const buf = await fetchBuffer(pick(await burgers()), { headers: WIKI_HEADERS })
      await ctx.followUp({ content: 'Random Burger:', files: [file(buf, 'burger.jpg')] })
    }
  },
})
