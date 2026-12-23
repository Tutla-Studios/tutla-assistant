/** Deletes messages that a rule of the server doesn't allow. */
import { PermissionFlagsBits, type Client, type Guild, type GuildMember, type Message } from 'discord.js'
import { Prisma } from '@/generated/prisma/client'
import { SettingError } from '@/systems/settings/builder'
import type { AutoDeleteRule } from './types'
import { prisma } from '@/lib/database/prisma'
import { getConfig } from '@/systems/shared/config'
import { json, line, object, phrases, saved, strings, whole, type Editor } from '@/systems/shared/input'
import { buildMessage, channelValues, parseSpec, serverValues, userValues } from '@/systems/shared/messages'
import { checkPattern, findPattern } from '@/systems/shared/pattern'
import { hasNonAscii, hasPhrase, hasSwear } from './swears'

export const MAX_RULES = 25
/** Regexes of all rules together, for one message. See REGEX_BUDGET in ./autoresponder. */
const REGEX_BUDGET = 100
const WARNING_MS = 8000

/** A regex that was there already stays, also after premium ended. */
export function premiumPattern(raw: unknown, before: string | null | undefined, editor: Editor): string | null {
  const regex = typeof raw === 'string' && raw.trim() ? raw.trim() : null
  if (!regex || regex === before) return regex
  if (!editor.premium) throw new SettingError('A regex filter needs Tutla Premium.')
  if (regex.length > 500) throw new SettingError('A regex can be at most 500 characters.')
  checkPattern(regex)
  return regex
}

export async function saveAutoDelete(guild: Guild, id: unknown, raw: unknown, editor: Editor): Promise<void> {
  const input = object(raw)
  const { autoDelete } = await getConfig(guild.id)
  const now = autoDelete.find((r) => r.id === id)
  if (id !== null && !now) throw new SettingError('That rule no longer exists.')
  if (!now && autoDelete.length >= MAX_RULES) throw new SettingError(`A server can have at most ${MAX_RULES} auto delete rules.`)

  const next = {
    name: line(input.name, 1, 60, 'The name'),
    enabled: input.enabled !== false,
    channelIds: strings(input.channelIds, 100).filter((c) => guild.channels.cache.has(c)),
    swears: input.swears === true,
    nonAscii: input.nonAscii === true,
    words: phrases(input.words),
    regex: premiumPattern(input.regex, now?.regex, editor),
    delay: whole(input.delay ?? 0, 0, 604_800, 'The delay'),
    warning: input.warning ? parseSpec(input.warning, 'autoDelete') : null,
  }
  if (!next.channelIds.length && !hasFilter(next)) throw new SettingError('Without a filter, this deletes every message. Choose a filter, or the channels where that should happen.')
  const data = { ...next, channelIds: json(next.channelIds), words: json(next.words), warning: next.warning ? json(next.warning) : Prisma.DbNull }
  await saved(guild, now ? prisma.autoDeleteRule.update({ where: { id: now.id }, data }) : prisma.autoDeleteRule.create({ data: { guildId: guild.id, ...data } }))
}

export async function deleteAutoDelete(guild: Guild, id: unknown): Promise<void> {
  if (typeof id !== 'number') throw new SettingError('Unknown rule.')
  await saved(guild, prisma.autoDeleteRule.deleteMany({ where: { id, guildId: guild.id } }))
}

const hasFilter = (r: Pick<AutoDeleteRule, 'swears' | 'nonAscii' | 'words' | 'regex'>) => r.swears || r.nonAscii || r.words.length > 0 || !!r.regex

/** The first rule a text breaks. */
export function brokenRule(rules: AutoDeleteRule[], text: string): AutoDeleteRule | undefined {
  let spent = 0
  const regex = (pattern: string) => {
    if (spent > REGEX_BUDGET) return false
    const start = performance.now()
    const found = findPattern(pattern, text)
    spent += performance.now() - start
    return !!found
  }
  return rules.find((r) => !hasFilter(r) || (r.swears && hasSwear(text)) || (r.nonAscii && hasNonAscii(text)) || hasPhrase(text, r.words) || (r.regex && regex(r.regex)))
}

const STAFF = [PermissionFlagsBits.Administrator, PermissionFlagsBits.ManageGuild, PermissionFlagsBits.ManageMessages, PermissionFlagsBits.KickMembers, PermissionFlagsBits.BanMembers, PermissionFlagsBits.ModerateMembers]

export const isStaff = (member: GuildMember) => member.permissions.any(STAFF)

/** "<channel>:<user>" to when they may be warned again, so a flood isn't answered with another one. */
const warned = new Map<string, number>()

/** True when the message is deleted right away, so nothing else should react to it. */
export async function moderate(message: Message<true>): Promise<boolean> {
  const { autoDelete } = await getConfig(message.guildId)
  const parent = message.channel.isThread() ? message.channel.parentId : null
  const rules = autoDelete.filter((r) => r.enabled && (!r.channelIds.length || r.channelIds.includes(message.channelId) || (!!parent && r.channelIds.includes(parent))))
  if (!rules.length) return false
  const rule = brokenRule(rules, message.content)
  if (!rule) return false
  const member = message.member ?? (await message.guild.members.fetch(message.author.id).catch(() => null))
  if (!member || isStaff(member) || !message.deletable) return false

  if (rule.warning) await warn(message, member, rule).catch((err) => console.warn(`Can't warn a member in ${message.guild.name}:`, err.message))
  if (rule.delay > 0) {
    const dueAt = new Date(Date.now() + rule.delay * 1000)
    await prisma.pendingDelete.upsert({ where: { messageId: message.id }, update: {}, create: { messageId: message.id, channelId: message.channelId, dueAt } })
    return false
  }
  await message.delete().catch((err) => console.warn(`Can't delete a message in ${message.guild.name}:`, err.message))
  return true
}

async function warn(message: Message<true>, member: GuildMember, rule: AutoDeleteRule) {
  const key = `${message.channelId}:${member.id}`
  const now = Date.now()
  if ((warned.get(key) ?? 0) > now) return
  warned.set(key, now + WARNING_MS)
  if (warned.size > 5000) for (const [k, until] of warned) if (until <= now) warned.delete(k)
  const values = { ...serverValues(message.guild), ...userValues(message.author, member), ...channelValues(message.channel), rule: rule.name }
  const sent = await message.channel.send(buildMessage(rule.warning!, values, { ping: [member.id] }))
  // In the database, so it also goes away when the bot restarts in between.
  await prisma.pendingDelete.create({ data: { messageId: sent.id, channelId: sent.channelId, dueAt: new Date(now + WARNING_MS) } })
}

/** Delete what is due. */
export async function runPendingDeletes(client: Client): Promise<void> {
  const rows = await prisma.pendingDelete.findMany({ where: { dueAt: { lte: new Date() } }, take: 200 })
  if (!rows.length) return
  await prisma.pendingDelete.deleteMany({ where: { messageId: { in: rows.map((r) => r.messageId) } } })
  for (const row of rows) {
    const channel = client.channels.cache.get(row.channelId)
    // Somebody else may have deleted it already.
    if (channel?.isTextBased()) await channel.messages.delete(row.messageId).catch(() => null)
  }
}
