/**
 * What is set up in each server. Asked for on almost every event, so it is kept in memory. The bot and the dashboard run in the same process, and every
 * change goes through `saved` in ./input, which drops the server from here.
 */
import { prisma } from '@/lib/database/prisma'
import { type AutoBanConfig, NO_AUTOBAN } from '@/systems/autoban/types'
import type { AutoDeleteRule } from '@/systems/autodelete/types'
import type { AutoMessageConfig } from '@/systems/automessages/types'
import type { AutoResponseConfig } from '@/systems/autoresponder/types'
import type { FormConfig } from '@/systems/forms/types'
import type { GreetingConfig, GreetingKind } from '@/systems/greetings/types'
import { type LevelsConfig, NO_LEVELS } from '@/systems/levels/types'
import { type LoggingConfig, NO_LOGGING } from '@/systems/logging/types'
import type { AutoRoleConfig, ReactionRoleConfig } from '@/systems/roles/types'
import type { StarboardConfig } from '@/systems/starboards/types'
import type { TicketPanelConfig } from '@/systems/tickets/types'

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
