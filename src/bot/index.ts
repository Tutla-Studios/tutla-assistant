import { Client, Events, GatewayIntentBits, Partials } from 'discord.js'
import { setDiscordClient } from '@/lib/discord/bot'
import { deployCommands } from '@/bot/commands'
import { installLogCapture } from './log-capture'
import { execute as onReady } from '@/bot/events/ready'
import { execute as onMessageCreate } from '@/bot/events/messageCreate'
import { execute as onInteractionCreate } from '@/bot/events/interactionCreate'
import { registerServerFeatures } from '@/bot/events/serverEvents'
import { registerLogging } from '@/systems/logging/handlers'

/**
 * Privileged intents have to be switched on in the developer portal, and Discord refuses the whole
 * login when one isn't. So ask which are on, and go without the others.
 */
const PRIVILEGED = [
  // GATEWAY_GUILD_MEMBERS, GATEWAY_GUILD_MEMBERS_LIMITED
  { intent: GatewayIntentBits.GuildMembers, flags: (1 << 14) | (1 << 15), name: 'Server Members', needed: 'welcome and leave messages, member logging and /random user' },
  // GATEWAY_PRESENCE, GATEWAY_PRESENCE_LIMITED
  { intent: GatewayIntentBits.GuildPresences, flags: (1 << 12) | (1 << 13), name: 'Presence', needed: 'online status in /userinfo and /server' },
  // GATEWAY_MESSAGE_CONTENT, GATEWAY_MESSAGE_CONTENT_LIMITED
  { intent: GatewayIntentBits.MessageContent, flags: (1 << 18) | (1 << 19), name: 'Message Content', needed: 'auto responses, message logging and the question of the day' },
]

async function privilegedIntents(): Promise<GatewayIntentBits[]> {
  const res = await fetch('https://discord.com/api/v10/applications/@me', {
    headers: { Authorization: `Bot ${process.env.DISCORD_TOKEN}` },
  })
  if (!res.ok) throw new Error(`Discord rejected DISCORD_TOKEN (HTTP ${res.status})`)
  const { flags = 0 } = (await res.json()) as { flags?: number }
  return PRIVILEGED.filter((p) => {
    if (flags & p.flags) return true
    console.warn(`The ${p.name} intent is off in the Discord developer portal (Bot page), so ${p.needed} won't work.`)
    return false
  }).map((p) => p.intent)
}

export async function initBot() {
  installLogCapture()
  if (!process.env.DISCORD_TOKEN) {
    console.warn('DISCORD_TOKEN is not set, starting the website without the bot')
    return
  }
  const client = new Client({
    intents: [
      GatewayIntentBits.Guilds,
      GatewayIntentBits.GuildModeration,
      GatewayIntentBits.GuildExpressions,
      GatewayIntentBits.GuildIntegrations,
      GatewayIntentBits.GuildWebhooks,
      GatewayIntentBits.GuildInvites,
      GatewayIntentBits.GuildVoiceStates,
      GatewayIntentBits.GuildMessages,
      GatewayIntentBits.GuildMessageReactions,
      GatewayIntentBits.GuildMessageTyping,
      GatewayIntentBits.GuildMessagePolls,
      GatewayIntentBits.GuildScheduledEvents,
      GatewayIntentBits.AutoModerationConfiguration,
      GatewayIntentBits.AutoModerationExecution,
      GatewayIntentBits.DirectMessages,
      GatewayIntentBits.DirectMessageReactions,
      GatewayIntentBits.DirectMessageTyping,
      GatewayIntentBits.DirectMessagePolls,
      ...(await privilegedIntents()),
    ],
    // Without these, nothing is heard about messages, members and reactions from before the bot started.
    partials: [Partials.Message, Partials.Reaction, Partials.User, Partials.Channel, Partials.GuildMember, Partials.GuildScheduledEvent, Partials.SoundboardSound],
  })

  client.once(Events.ClientReady, (c) => onReady(c))
  client.on(Events.MessageCreate, onMessageCreate)
  client.on(Events.InteractionCreate, onInteractionCreate)
  registerServerFeatures(client)
  registerLogging(client)
  client.on(Events.Error, (err) => console.error('Discord client error:', err))

  await client.login(process.env.DISCORD_TOKEN)
  setDiscordClient(client)

  await deployCommands()
}
