import { Client, Events, GatewayIntentBits } from 'discord.js'
import { setDiscordClient } from '@/lib/bot'
import { deployCommands } from './commands'
import { installLogCapture } from './utils/logs'
import { execute as onReady } from './events/ready'
import { execute as onMessageCreate } from './events/messageCreate'
import { execute as onInteractionCreate } from './events/interactionCreate'

/**
 * Privileged intents have to be switched on in the developer portal, and Discord refuses the whole
 * login when one isn't. So ask which are on, and go without the others.
 */
const PRIVILEGED = [
  // GATEWAY_GUILD_MEMBERS, GATEWAY_GUILD_MEMBERS_LIMITED
  { intent: GatewayIntentBits.GuildMembers, flags: (1 << 14) | (1 << 15), name: 'Server Members', needed: '/random user' },
  // GATEWAY_MESSAGE_CONTENT, GATEWAY_MESSAGE_CONTENT_LIMITED
  { intent: GatewayIntentBits.MessageContent, flags: (1 << 18) | (1 << 19), name: 'Message Content', needed: 'the question of the day' },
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
      GatewayIntentBits.GuildMessages,
      GatewayIntentBits.GuildVoiceStates,
      GatewayIntentBits.DirectMessages,
      GatewayIntentBits.DirectMessageReactions,
      ...(await privilegedIntents()),
    ],
  })

  client.once(Events.ClientReady, (c) => onReady(c))
  client.on(Events.MessageCreate, onMessageCreate)
  client.on(Events.InteractionCreate, onInteractionCreate)
  client.on(Events.Error, (err) => console.error('Discord client error:', err))

  await client.login(process.env.DISCORD_TOKEN)
  setDiscordClient(client)

  await deployCommands()
}
