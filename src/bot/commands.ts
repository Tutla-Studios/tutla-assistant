/** Every slash command, and sending them to Discord. A new command only has to be added here. */
import {
    Collection,
    REST,
    Routes,
    ApplicationIntegrationType,
    InteractionContextType,
} from 'discord.js'
import ai from '@/commands/ai/ai'
import detectai from '@/commands/ai/detectai'
import image from '@/commands/ai/image'
import add from '@/commands/bot/add'
import changelog from '@/commands/bot/changelog'
import connect from '@/commands/bot/connect'
import dashboard from '@/commands/bot/dashboard'
import help from '@/commands/bot/help'
import list from '@/commands/bot/list'
import panel from '@/commands/bot/panel'
import ping from '@/commands/bot/ping'
import premium from '@/commands/bot/premium'
import tutla from '@/commands/bot/tutla'
import base64 from '@/commands/computing/base64'
import binary from '@/commands/computing/binary'
import calculate from '@/commands/computing/calculate'
import coderoast from '@/commands/computing/coderoast'
import github from '@/commands/computing/github'
import ip from '@/commands/computing/ip'
import program from '@/commands/computing/program'
import qr from '@/commands/computing/qr'
import search from '@/commands/computing/search'
import whois from '@/commands/computing/whois'
import activesite from '@/commands/fun/activesite'
import advice from '@/commands/fun/advice'
import antinpc from '@/commands/fun/antinpc'
import catfact from '@/commands/fun/catfact'
import chatded from '@/commands/fun/chatded'
import doxx from '@/commands/fun/doxx'
import fact from '@/commands/fun/fact'
import furry from '@/commands/fun/furry'
import gay from '@/commands/fun/gay'
import joke from '@/commands/fun/joke'
import joshify from '@/commands/fun/joshify'
import kanye from '@/commands/fun/kanye'
import l from '@/commands/fun/l'
import match from '@/commands/fun/match'
import nuke from '@/commands/fun/nuke'
import qotd from '@/commands/fun/qotd'
import racisim from '@/commands/fun/racisim'
import rizz from '@/commands/fun/rizz'
import sex from '@/commands/fun/sex'
import showerthought from '@/commands/fun/showerthought'
import bruh from '@/commands/image/bruh'
import bubble from '@/commands/image/bubble'
import caption from '@/commands/image/caption'
import color from '@/commands/image/color'
import colorblind from '@/commands/image/colorblind'
import instagram from '@/commands/info/instagram'
import modrinth from '@/commands/info/modrinth'
import server from '@/commands/info/server'
import userinfo from '@/commands/info/userinfo'
import word from '@/commands/info/word'
import youtube from '@/commands/info/youtube'
import create from '@/commands/server/create'
import eightBall from '@/commands/tools/8ball'
import afk from '@/commands/tools/afk'
import ansiformat from '@/commands/tools/ansi'
import brain from '@/commands/tools/brain'
import coinflip from '@/commands/tools/coinflip'
import convert from '@/commands/tools/convert'
import dice from '@/commands/tools/dice'
import dm from '@/commands/tools/dm'
import emoji from '@/commands/tools/emoji'
import freaky from '@/commands/tools/freaky'
import pokemon from '@/commands/tools/pokemon'
import poll from '@/commands/tools/poll'
import random from '@/commands/tools/random'
import regional from '@/commands/tools/regional'
import roast from '@/commands/tools/roast'
import say from '@/commands/tools/say'
import time from '@/commands/tools/time'
import translate from '@/commands/tools/translate'
import urlshortner from '@/commands/tools/urlshortner'
import weather from '@/commands/tools/weather'
import autoresponder from '@/systems/autoresponder/command'
import coins from '@/systems/economy/commands/coins'
import daily from '@/systems/economy/commands/daily'
import pay from '@/systems/economy/commands/pay'
import rob from '@/systems/economy/commands/rob'
import tutlaStats from '@/systems/economy/commands/tutla-stats'
import embed from '@/systems/embeds/command'
import game from '@/systems/games/command'
import giveaway from '@/systems/giveaways/command'
import greeting from '@/systems/greetings/command'
import leaderboard from '@/systems/levels/commands/leaderboard'
import level from '@/systems/levels/commands/level'
import xp from '@/systems/levels/commands/xp'
import logging from '@/systems/logging/command'
import player from '@/systems/music/command'
import riddance from '@/systems/riddance/command'
import settings from '@/systems/settings/commands/settings'
import subscribe from '@/systems/settings/commands/subscribe'
import starboard from '@/systems/starboards/command'
import staffCommand from '@/systems/staff/command'
import modCommand from '@/systems/moderation/command'
import supportCommand from '@/systems/support/command'
import studio from '@/systems/studio/command'
import report from '@/systems/tracker/commands/report'
import suggest from '@/systems/tracker/commands/suggest'
import tracker from '@/systems/tracker/commands/tracker'
import { CommandScope, type Command } from './command'
import { contextMenus } from './context-menus'

export type { Command } from './command'

/** In the order /help shows them. */
const ALL: Command[] = [
  ping, help, add, ansiformat, afk, eightBall, freaky, regional, brain, emoji, coinflip, dice, pokemon, roast,
  weather, translate, time, urlshortner, poll, convert, random, ai, image, detectai, base64, binary,
  calculate, coderoast, github, program, qr, whois, ip, search, coins, daily, pay, rob, tutlaStats, bruh,
  caption, color, colorblind, bubble, server, userinfo, word, instagram, modrinth, youtube, antinpc, fact,
  kanye, catfact, qotd, joke, chatded, advice, furry, showerthought, racisim, gay, activesite, doxx, sex,
  match, joshify, l, nuke, rizz, create, game, riddance, studio, player, list, panel, settings, changelog,
  connect, dashboard, dm, premium, report, say, subscribe, suggest, tracker, tutla,
  autoresponder, embed, giveaway, greeting, leaderboard, level, logging, starboard, xp, staffCommand, modCommand, supportCommand,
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
    await rest.put(Routes.applicationCommands(clientId), { body: [...applicationWide.map(toBody), ...contextMenus.map((m) => m.data.toJSON())] })
    console.log(`Deployed ${applicationWide.length} application command(s) and ${contextMenus.length} app(s) in menus`)
  }
}
