import {
  SlashCommandBuilder,
  AttachmentBuilder,
  GatewayIntentBits,
  type ChatInputCommandInteraction,
} from 'discord.js'
import { CommandError } from '@/bot/helpers/errors'
import { fetchBuffer, fetchJson } from '@/bot/helpers/http'
import { pick, randInt } from '@/bot/helpers/random'
import { cached } from '@/lib/database/redis'
import { CommandCategory, CommandScope } from '@/bot/command-types'

export const scope = CommandScope.All
export const category = CommandCategory.Tools
export const help =
  'Picks something at random: a number, a server member, an image, a profile picture or a burger.'

export const data = new SlashCommandBuilder()
  .setName('random')
  .setDescription('Random choice')
  .addStringOption((opt) =>
    opt
      .setName('type')
      .setDescription('Select random type')
      .setRequired(true)
      .addChoices(
        { name: 'Number', value: 'number' },
        { name: 'User', value: 'user' },
        { name: 'Image', value: 'image' },
        { name: 'ProfilePicture', value: 'pfp' },
        { name: 'Burger', value: 'burger' },
      ),
  )
  .addIntegerOption((opt) =>
    opt.setName('range_start').setDescription('Range start (number type only)'),
  )
  .addIntegerOption((opt) =>
    opt.setName('range_end').setDescription('Range end (number type only)'),
  )
  .addBooleanOption((opt) =>
    opt.setName('mention').setDescription('Mention the user (user type only)'),
  )

const WIKI_HEADERS = { 'User-Agent': 'tutla-assistant (Discord bot)' }
const PFP_STYLES = ['adventurer', 'avataaars', 'bottts', 'fun-emoji', 'lorelei', 'micah', 'notionists', 'open-peeps', 'personas', 'pixel-art', 'thumbs'] as const

/** Photos of burgers on Wikimedia Commons. */
function burgers(): Promise<string[]> {
  return cached('random:burgers', 24 * 60 * 60, async () => {
    const params = new URLSearchParams({
      action: 'query', format: 'json', generator: 'search', gsrnamespace: '6', gsrlimit: '100',
      gsrsearch: 'hamburger cheeseburger incategory:"Hamburgers|Cheeseburgers|Hamburgers in the United States" filemime:image/jpeg',
      prop: 'imageinfo', iiprop: 'url', iiurlwidth: '800',
    })
    const data = await fetchJson(`https://commons.wikimedia.org/w/api.php?${params}`, { headers: WIKI_HEADERS })
    const urls = Object.values<any>(data.query?.pages ?? {}).map((p) => p.imageinfo?.[0]?.thumburl).filter(Boolean)
    if (!urls.length) throw new CommandError('All out of burgers. Try again in a minute.')
    return urls
  })
}

export async function execute(ctx: ChatInputCommandInteraction) {
  const type = ctx.options.getString('type', true)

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
    const picked = arr[Math.floor(Math.random() * arr.length)]
    const mention = ctx.options.getBoolean('mention') ?? false
    await ctx.followUp(`Selected: ${mention ? picked.toString() : picked.user.username}`)
    return
  }

  if (type === 'image') {
    await ctx.deferReply()
    const buf = await fetchBuffer('https://picsum.photos/512/512')
    await ctx.followUp({ content: 'Random Image:', files: [new AttachmentBuilder(buf, { name: 'image.jpg' })] })
    return
  }

  if (type === 'pfp') {
    await ctx.deferReply()
    const buf = await fetchBuffer(`https://api.dicebear.com/9.x/${pick(PFP_STYLES)}/png?size=256&backgroundType=gradientLinear&backgroundColor=b6e3f4,c0aede,d1d4f9,ffd5dc,ffdfbf&seed=${randInt(1, 1e9)}`)
    await ctx.followUp({ content: 'Random PFP:', files: [new AttachmentBuilder(buf, { name: 'pfp.png' })] })
    return
  }

  if (type === 'burger') {
    await ctx.deferReply()
    const buf = await fetchBuffer(pick(await burgers()), { headers: WIKI_HEADERS })
    await ctx.followUp({ content: 'Random Burger:', files: [new AttachmentBuilder(buf, { name: 'burger.jpg' })] })
  }
}
