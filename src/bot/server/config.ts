/**
 * What is set up in each server. Asked for on almost every event, so it is kept in memory. The bot and the dashboard run in the same process, and every
 * change goes through `saved` in ./input, which drops the server from here.
 */
import { prisma } from '@/lib/prisma'
import { NO_AUTOBAN, type AutoBanConfig, type AutoDeleteRule, type AutoMessageConfig, type AutoRoleConfig, type FormConfig, type LevelsConfig, type ReactionRoleConfig, type TicketPanelConfig } from '@/lib/features'
import { textMessage, type MessageSpec } from '@/lib/message-spec'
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
  autoDelete: AutoDeleteRule[]
  autoBan: AutoBanConfig
  autoMessages: AutoMessageConfig[]
  autoRoles: AutoRoleConfig
  reactionRoles: ReactionRoleConfig[]
  forms: FormConfig[]
  ticketPanels: TicketPanelConfig[]
  levels: LevelsConfig
}

export const NO_LOGGING: LoggingConfig = { channelId: null, events: {}, ignoredChannels: [], largeAvatars: false }

export const NO_LEVELS: LevelsConfig = {
  enabled: false, minXp: 15, maxXp: 25, cooldown: 60, voiceXp: 0, announce: 'same', channelId: null,
  message: textMessage('GG ${user.mention}, you are now level **${level}**!'),
  rewards: [], stack: true, ignoredChannels: [], ignoredRoles: [], boosts: [],
}

async function load(guildId: string): Promise<ServerConfig> {
  const [logging, greetings, autoResponses, starboards, autoDelete, autoBan, autoMessages, autoRoles, reactionRoles, forms, ticketPanels, levels] = await Promise.all([
    prisma.serverLogging.findUnique({ where: { guildId }, omit: { guildId: true, updatedAt: true } }),
    prisma.serverGreeting.findMany({ where: { guildId }, omit: { guildId: true, updatedAt: true } }),
    prisma.autoResponse.findMany({ where: { guildId }, orderBy: { id: 'asc' }, omit: { guildId: true, createdAt: true } }),
    prisma.starboard.findMany({ where: { guildId }, orderBy: { id: 'asc' }, omit: { guildId: true, createdAt: true } }),
    prisma.autoDeleteRule.findMany({ where: { guildId }, orderBy: { id: 'asc' }, omit: { guildId: true, createdAt: true } }),
    prisma.autoBan.findUnique({ where: { guildId }, omit: { guildId: true } }),
    prisma.autoMessage.findMany({ where: { guildId }, orderBy: { id: 'asc' }, omit: { guildId: true, createdAt: true, nextAt: true, lastMessageId: true } }),
    prisma.autoRole.findUnique({ where: { guildId }, omit: { guildId: true } }),
    prisma.reactionRole.findMany({ where: { guildId }, orderBy: { id: 'asc' }, omit: { guildId: true, createdAt: true } }),
    prisma.form.findMany({ where: { guildId }, orderBy: { id: 'asc' }, omit: { guildId: true, createdAt: true } }),
    prisma.ticketPanel.findMany({ where: { guildId }, orderBy: { id: 'asc' }, omit: { guildId: true, createdAt: true } }),
    prisma.levelConfig.findUnique({ where: { guildId }, omit: { guildId: true } }),
  ])
  // The JSON columns are only ever written by code that checks them.
  return {
    logging: (logging as LoggingConfig | null) ?? NO_LOGGING,
    greetings: Object.fromEntries(greetings.map(({ kind, ...g }) => [kind, g as unknown as GreetingConfig])),
    autoResponses: autoResponses as unknown as AutoResponseConfig[],
    starboards: starboards as unknown as StarboardConfig[],
    autoDelete: autoDelete as unknown as AutoDeleteRule[],
    autoBan: (autoBan as AutoBanConfig | null) ?? NO_AUTOBAN,
    autoMessages: autoMessages as unknown as AutoMessageConfig[],
    autoRoles: (autoRoles as AutoRoleConfig | null) ?? { roleIds: [], botRoleIds: [] },
    reactionRoles: reactionRoles as unknown as ReactionRoleConfig[],
    forms: forms as unknown as FormConfig[],
    ticketPanels: ticketPanels as unknown as TicketPanelConfig[],
    levels: (levels as unknown as LevelsConfig | null) ?? NO_LEVELS,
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
