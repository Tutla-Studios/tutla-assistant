/**
 * What is set up in each server: logging, greetings, auto responses and starboards. Asked for on almost
 * every event, so it is kept in memory. The bot and the dashboard run in the same process, and every
 * change goes through ./store, which drops the server from here.
 */
import { prisma } from '@/lib/prisma'
import type { MessageSpec } from '@/lib/message-spec'
import type { EventSetting } from '@/bot/logging/events'

export type GreetingKind = 'welcome' | 'leave'
export type MatchKind = 'contains' | 'word' | 'starts' | 'exact' | 'regex'
export type StarboardMode = 'board' | 'log'

export interface LoggingConfig {
  channelId: string | null
  events: Record<string, EventSetting>
  ignoredChannels: string[]
  largeAvatars: boolean
}

export interface GreetingConfig {
  enabled: boolean
  channelId: string | null
  message: MessageSpec
  dm: MessageSpec | null
  roleIds: string[]
  bots: boolean
}

export interface AutoResponseConfig {
  id: number
  trigger: string
  match: MatchKind
  message: MessageSpec
  reply: boolean
  deleteTrigger: boolean
  cooldown: number
  channelIds: string[]
  enabled: boolean
}

export interface StarboardConfig {
  id: number
  channelId: string
  emojiKey: string
  emoji: string
  threshold: number
  mode: StarboardMode
  size: number
  message: MessageSpec
  entry: string
  selfStar: boolean
  enabled: boolean
  messageId: string | null
}

export interface ServerConfig {
  logging: LoggingConfig
  greetings: Partial<Record<GreetingKind, GreetingConfig>>
  autoResponses: AutoResponseConfig[]
  starboards: StarboardConfig[]
}

export const NO_LOGGING: LoggingConfig = { channelId: null, events: {}, ignoredChannels: [], largeAvatars: false }

async function load(guildId: string): Promise<ServerConfig> {
  const [logging, greetings, autoResponses, starboards] = await Promise.all([
    prisma.serverLogging.findUnique({ where: { guildId }, omit: { guildId: true, updatedAt: true } }),
    prisma.serverGreeting.findMany({ where: { guildId }, omit: { guildId: true, updatedAt: true } }),
    prisma.autoResponse.findMany({ where: { guildId }, orderBy: { id: 'asc' }, omit: { guildId: true, createdAt: true } }),
    prisma.starboard.findMany({ where: { guildId }, orderBy: { id: 'asc' }, omit: { guildId: true, createdAt: true } }),
  ])
  // The JSON columns are only ever written by ./store, which checks them.
  return {
    logging: (logging as LoggingConfig | null) ?? NO_LOGGING,
    greetings: Object.fromEntries(greetings.map(({ kind, ...g }) => [kind, g as unknown as GreetingConfig])),
    autoResponses: autoResponses as unknown as AutoResponseConfig[],
    starboards: starboards as unknown as StarboardConfig[],
  }
}

const globalForConfig = globalThis as unknown as { serverConfigs?: Map<string, Promise<ServerConfig>> }
const configs = (globalForConfig.serverConfigs ??= new Map())

export function getConfig(guildId: string): Promise<ServerConfig> {
  let config = configs.get(guildId)
  if (!config) {
    config = load(guildId)
    configs.set(guildId, config)
    // Try again next time when the database was down.
    config.catch(() => configs.delete(guildId))
  }
  return config
}

export const dropConfig = (guildId: string) => void configs.delete(guildId)

/** Reactions are compared without the invisible "draw this as an emoji" character, which comes and goes. */
export const emojiKey = (emoji: { id: string | null; name: string | null }) => emoji.id ?? (emoji.name ?? '').replace(/️/g, '')
