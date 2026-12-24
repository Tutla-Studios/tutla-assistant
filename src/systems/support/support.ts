/** Support messages: saved answers staff send with /support or !!support <name>, to someone or to the channel. */
import type { Guild, GuildMember } from 'discord.js'
import { prisma } from '@/lib/database/prisma'
import { SettingError } from '@/systems/settings/builder'
import { json, knownRoles, line, object, strings } from '@/systems/shared/input'
import { buildMessage, channelValues, parseSpec, serverValues, userValues } from '@/systems/shared/messages'
import { managesServer, staffCheck } from '@/systems/staff/staff'
import type { MessageSpec } from '@/lib/messages/message-spec'
import { MAX_TOPICS, type SupportTopicView } from './types'

type Row = Awaited<ReturnType<typeof prisma.supportTopic.findFirstOrThrow>>
const list = (raw: unknown) => (Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : [])

const view = (t: Row): SupportTopicView => ({
  id: t.id, name: t.name, aliases: list(t.aliases), description: t.description, message: t.message as unknown as MessageSpec,
  hidden: t.hidden, roleIds: list(t.roleIds), everyone: t.everyone, deleteCommand: t.deleteCommand, uses: t.uses,
})

const globalForSupport = globalThis as unknown as { supportTopics?: Map<string, Promise<SupportTopicView[]>> }
const cache = (globalForSupport.supportTopics ??= new Map())

export function supportTopics(guildId: string): Promise<SupportTopicView[]> {
  let topics = cache.get(guildId)
  if (!topics) {
    topics = prisma.supportTopic.findMany({ where: { guildId }, orderBy: { name: 'asc' } }).then((rows) => rows.map(view))
    cache.set(guildId, topics)
    topics.catch(() => cache.delete(guildId))
  }
  return topics
}

const forget = (guildId: string) => void cache.delete(guildId)

export async function findTopic(guildId: string, name: string): Promise<SupportTopicView | undefined> {
  const n = name.trim().toLowerCase()
  return (await supportTopics(guildId)).find((t) => t.name === n || t.aliases.includes(n))
}

/** Whether a member may send a support message. */
export async function maySend(member: GuildMember, topic: SupportTopicView): Promise<boolean> {
  if (topic.everyone || managesServer(member)) return true
  if (topic.roleIds.length) return member.roles.cache.hasAny(...topic.roleIds)
  return staffCheck(member, 'support')
}

export function topicMessage(guild: Guild, topic: SupportTopicView, author: GuildMember, target: GuildMember | null, channel: Parameters<typeof channelValues>[0]) {
  const forWhom = target ?? author
  const values = {
    ...serverValues(guild), ...channelValues(channel), ...userValues(forWhom.user, forWhom),
    'author.mention': author.toString(), 'author.name': author.displayName, topic: topic.name,
  }
  return buildMessage(topic.message, values, { ping: target ? [target.id] : [] })
}

export const countUse = (topic: SupportTopicView) => prisma.supportTopic.update({ where: { id: topic.id }, data: { uses: { increment: 1 } } }).catch(() => null)

const NAME = /^[\p{L}\p{N}_-]{1,32}$/u

function parseTopic(guild: Guild, raw: unknown) {
  const t = object(raw)
  const name = line(t.name, 1, 32, 'The name').toLowerCase()
  if (!NAME.test(name)) throw new SettingError('A name is one word of letters, numbers, - and _.')
  const aliases = [...new Set(strings(t.aliases, 10).map((a) => a.trim().toLowerCase()).filter(Boolean))]
  for (const a of aliases) if (!NAME.test(a)) throw new SettingError(`"${a}" can't be a name: use one word of letters, numbers, - and _.`)
  return {
    name,
    aliases: json(aliases.filter((a) => a !== name)),
    description: typeof t.description === 'string' ? t.description.slice(0, 100) : '',
    message: json(parseSpec(t.message, 'support')),
    hidden: t.hidden === true,
    roleIds: json(knownRoles(guild, t.roleIds)),
    everyone: t.everyone === true,
    deleteCommand: t.deleteCommand === true,
  }
}

/** `id` null makes a new one. */
export async function saveTopic(guild: Guild, id: number | null, raw: unknown): Promise<void> {
  const data = parseTopic(guild, raw)
  const others = (await supportTopics(guild.id)).filter((t) => t.id !== id)
  const names = [data.name, ...(data.aliases as string[])]
  const clash = others.find((t) => names.some((n) => n === t.name || t.aliases.includes(n)))
  if (clash) throw new SettingError(`"${clash.name}" already has one of these names.`)
  if (id === null) {
    if (others.length >= MAX_TOPICS) throw new SettingError(`A server can have at most ${MAX_TOPICS} support messages.`)
    await prisma.supportTopic.create({ data: { guildId: guild.id, ...data } })
  } else {
    const { count } = await prisma.supportTopic.updateMany({ where: { id: Number(id), guildId: guild.id }, data })
    if (!count) throw new SettingError('That support message is gone.')
  }
  forget(guild.id)
}

export async function deleteTopic(guild: Guild, id: number): Promise<void> {
  await prisma.supportTopic.deleteMany({ where: { id: Number(id), guildId: guild.id } })
  forget(guild.id)
}
