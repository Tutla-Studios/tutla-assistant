/** Who may use which command where: the command rules of a server. Checked for slash and text commands. */
import type { GuildMember } from 'discord.js'
import { prisma } from '@/lib/database/prisma'
import { managesServer } from '@/systems/staff/staff'

import type { CommandRuleView } from './types'

const list = (raw: unknown): string[] => (Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : [])

const globalForRules = globalThis as unknown as { commandRules?: Map<string, Promise<CommandRuleView[]>> }
const cache = (globalForRules.commandRules ??= new Map())

export function commandRules(guildId: string): Promise<CommandRuleView[]> {
  let rules = cache.get(guildId)
  if (!rules) {
    rules = prisma.commandRule.findMany({ where: { guildId }, orderBy: { id: 'asc' } }).then((rows) =>
      rows.map((r) => ({ command: r.command, allowRoles: list(r.allowRoles), denyRoles: list(r.denyRoles), allowChannels: list(r.allowChannels), denyChannels: list(r.denyChannels), versions: r.versions as CommandRuleView['versions'] })),
    )
    cache.set(guildId, rules)
    rules.catch(() => cache.delete(guildId))
  }
  return rules
}

export const forgetCommandRules = (guildId: string) => void cache.delete(guildId)

/**
 * Why a member may not use a command here, or null. `command` is "warn" or "staff stats". The most exact
 * rule counts: "staff stats" over "staff" over "*". People who manage the server may always use them.
 */
export async function ruleProblem(member: GuildMember, channel: { id: string; parentId?: string | null }, commands: string[], version: 'slash' | 'text'): Promise<string | null> {
  const rules = await commandRules(member.guild.id)
  if (!rules.length) return null
  // A text command has its own name and that of its slash command, like "warn" and "mod warn".
  const names = commands.map((c) => c.toLowerCase())
  const rule = rules.find((r) => names.includes(r.command)) ?? rules.find((r) => names.some((n) => n.split(' ')[0] === r.command)) ?? rules.find((r) => r.command === '*')
  if (!rule || managesServer(member)) return null
  if (rule.versions === 'off') return 'This command is turned off in this server.'
  if (rule.versions !== 'both' && rule.versions !== version) return `Only the ${rule.versions === 'slash' ? 'slash' : 'text'} version of this command works here.`
  const here = [channel.id, channel.parentId].filter(Boolean) as string[]
  if (rule.denyChannels.some((id) => here.includes(id)) || (rule.allowChannels.length && !rule.allowChannels.some((id) => here.includes(id)))) return "This command can't be used in this channel."
  if (rule.denyRoles.some((id) => member.roles.cache.has(id)) || (rule.allowRoles.length && !rule.allowRoles.some((id) => member.roles.cache.has(id)))) return "You can't use this command here."
  return null
}
