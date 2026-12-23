/** Every slash command, and sending them to Discord. A new command only has to be added here. */
import {
  Collection,
  REST,
  Routes,
  ApplicationIntegrationType,
  InteractionContextType,
} from 'discord.js'
import * as ai from '@/commands/ai/ai'
import * as detectai from '@/commands/ai/detectai'
import * as image from '@/commands/ai/image'
import * as add from '@/commands/bot/add'
import * as changelog from '@/commands/bot/changelog'
import * as connect from '@/commands/bot/connect'
import * as dashboard from '@/commands/bot/dashboard'
import * as help from '@/commands/bot/help'
import * as list from '@/commands/bot/list'
import * as panel from '@/commands/bot/panel'
import * as ping from '@/commands/bot/ping'
import * as premium from '@/commands/bot/premium'
import * as reload from '@/commands/bot/reload'
import * as tutla from '@/commands/bot/tutla'
import * as version from '@/commands/bot/version'
import * as base64 from '@/commands/computing/base64'
import * as binary from '@/commands/computing/binary'
import * as calculate from '@/commands/computing/calculate'
import * as coderoast from '@/commands/computing/coderoast'
import * as github from '@/commands/computing/github'
import * as ip from '@/commands/computing/ip'
import * as program from '@/commands/computing/program'
import * as qr from '@/commands/computing/qr'
import * as search from '@/commands/computing/search'
import * as whois from '@/commands/computing/whois'
import * as activesite from '@/commands/fun/activesite'
import * as advice from '@/commands/fun/advice'
import * as antinpc from '@/commands/fun/antinpc'
import * as catfact from '@/commands/fun/catfact'
import * as chatded from '@/commands/fun/chatded'
import * as doxx from '@/commands/fun/doxx'
import * as fact from '@/commands/fun/fact'
import * as furry from '@/commands/fun/furry'
import * as gay from '@/commands/fun/gay'
import * as joke from '@/commands/fun/joke'
import * as joshify from '@/commands/fun/joshify'
import * as kanye from '@/commands/fun/kanye'
import * as l from '@/commands/fun/l'
import * as match from '@/commands/fun/match'
import * as nuke from '@/commands/fun/nuke'
import * as qotd from '@/commands/fun/qotd'
import * as racisim from '@/commands/fun/racisim'
import * as rizz from '@/commands/fun/rizz'
import * as sex from '@/commands/fun/sex'
import * as showerthought from '@/commands/fun/showerthought'
import * as bruh from '@/commands/image/bruh'
import * as bubble from '@/commands/image/bubble'
import * as caption from '@/commands/image/caption'
import * as color from '@/commands/image/color'
import * as colorblind from '@/commands/image/colorblind'
import * as instagram from '@/commands/info/instagram'
import * as modrinth from '@/commands/info/modrinth'
import * as server from '@/commands/info/server'
import * as userinfo from '@/commands/info/userinfo'
import * as word from '@/commands/info/word'
import * as youtube from '@/commands/info/youtube'
import * as admin from '@/commands/server/admin'
import * as create from '@/commands/server/create'
import * as eightBall from '@/commands/tools/8ball'
import * as afk from '@/commands/tools/afk'
import * as ansiformat from '@/commands/tools/ansi'
import * as brain from '@/commands/tools/brain'
import * as coinflip from '@/commands/tools/coinflip'
import * as convert from '@/commands/tools/convert'
import * as dice from '@/commands/tools/dice'
import * as dm from '@/commands/tools/dm'
import * as emoji from '@/commands/tools/emoji'
import * as freaky from '@/commands/tools/freaky'
import * as pokemon from '@/commands/tools/pokemon'
import * as poll from '@/commands/tools/poll'
import * as random from '@/commands/tools/random'
import * as regional from '@/commands/tools/regional'
import * as roast from '@/commands/tools/roast'
import * as say from '@/commands/tools/say'
import * as time from '@/commands/tools/time'
import * as translate from '@/commands/tools/translate'
import * as urlshortner from '@/commands/tools/urlshortner'
import * as weather from '@/commands/tools/weather'
import * as autoresponder from '@/systems/autoresponder/command'
import * as coins from '@/systems/economy/commands/coins'
import * as daily from '@/systems/economy/commands/daily'
import * as pay from '@/systems/economy/commands/pay'
import * as rob from '@/systems/economy/commands/rob'
import * as tutlaStats from '@/systems/economy/commands/tutla-stats'
import * as embed from '@/systems/embeds/command'
import * as game from '@/systems/games/command'
import * as giveaway from '@/systems/giveaways/command'
import * as greeting from '@/systems/greetings/command'
import * as leaderboard from '@/systems/levels/commands/leaderboard'
import * as level from '@/systems/levels/commands/level'
import * as xp from '@/systems/levels/commands/xp'
import * as logging from '@/systems/logging/command'
import * as player from '@/systems/music/command'
import * as settings from '@/systems/settings/commands/settings'
import * as subscribe from '@/systems/settings/commands/subscribe'
import * as starboard from '@/systems/starboards/command'
import * as studio from '@/systems/studio/command'
import * as report from '@/systems/tracker/commands/report'
import * as suggest from '@/systems/tracker/commands/suggest'
import * as tracker from '@/systems/tracker/commands/tracker'
import { CommandScope, type Command } from './command-types'

export type { Command } from './command-types'

/** In the order /help shows them. */
const ALL: Command[] = [
  ping, help, add, ansiformat, afk, eightBall, freaky, regional, brain, emoji, coinflip, dice, pokemon, roast,
  weather, translate, time, urlshortner, poll, convert, random, ai, image, detectai, base64, binary,
  calculate, coderoast, github, program, qr, whois, ip, search, coins, daily, pay, rob, tutlaStats, bruh,
  caption, color, colorblind, bubble, server, userinfo, word, instagram, modrinth, youtube, antinpc, fact,
  kanye, catfact, qotd, joke, chatded, advice, furry, showerthought, racisim, gay, activesite, doxx, sex,
  match, joshify, l, nuke, rizz, admin, create, game, studio, player, list, panel, settings, changelog,
  connect, dashboard, dm, premium, reload, report, say, subscribe, suggest, tracker, tutla, version,
  autoresponder, embed, giveaway, greeting, leaderboard, level, logging, starboard, xp,
]

export const commands = new Collection<string, Command>(ALL.map((command) => [command.data.name, command]))

const ALL_CONTEXTS = [
  InteractionContextType.Guild,
  InteractionContextType.BotDM,
  InteractionContextType.PrivateChannel,
]

function toBody(c: Command): object {
  const json = c.data.toJSON() as object
  switch (c.scope) {
    case CommandScope.User:
      return {
        ...json,
        integration_types: [ApplicationIntegrationType.UserInstall],
        contexts: ALL_CONTEXTS,
      }
    case CommandScope.All:
      return {
        ...json,
        integration_types: [
          ApplicationIntegrationType.GuildInstall,
          ApplicationIntegrationType.UserInstall,
        ],
        contexts: ALL_CONTEXTS,
      }
    default:
      return json
  }
}

export async function deployCommands() {
  const token = process.env.DISCORD_TOKEN
  const clientId = process.env.DISCORD_CLIENT_ID
  const guildId = process.env.DISCORD_GUILD_ID

  if (!token || !clientId) {
    console.warn('Skipping command deploy: DISCORD_TOKEN or DISCORD_CLIENT_ID not set')
    return
  }

  const rest = new REST().setToken(token)
  const all = [...commands.values()]

  const guildOnly = all.filter((c) => c.scope === CommandScope.Guild)
  const applicationWide = all.filter((c) => c.scope !== CommandScope.Guild)

  // Guild-scoped: instant deploy to one guild
  if (guildOnly.length > 0) {
    if (!guildId) {
      console.warn(`Skipping ${guildOnly.length} guild command(s): DISCORD_GUILD_ID not set`)
    } else {
      await rest.put(
        Routes.applicationGuildCommands(clientId, guildId),
        { body: guildOnly.map(toBody) },
      )
      console.log(`Deployed ${guildOnly.length} guild command(s) to ${guildId}`)
    }
  }

  // Global, user-install and everywhere commands share one route, and a PUT replaces
  // the whole set — so they must be sent together in a single request.
  if (applicationWide.length > 0) {
    await rest.put(Routes.applicationCommands(clientId), { body: applicationWide.map(toBody) })
    console.log(`Deployed ${applicationWide.length} application command(s)`)
  }
}
