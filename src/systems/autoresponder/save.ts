/** Changes from the dashboard and from commands, so nothing given to these functions is trusted. They throw SettingError for what the user can fix. */
import type { Guild } from 'discord.js'
import { prisma } from '@/lib/database/prisma'
import { textMessage } from '@/lib/messages/message-spec'
import { SettingError } from '@/systems/settings/builder'
import { getConfig } from '@/systems/shared/config'
import { json, object, saved, strings, whole } from '@/systems/shared/input'
import { parseSpec } from '@/systems/shared/messages'
import { checkPattern } from '@/systems/shared/pattern'
import type { AutoResponseConfig, MatchKind } from './types'

export const MAX_RESPONSES = 50
export const MAX_TRIGGER = 500
const MATCHES: readonly MatchKind[] = ['contains', 'word', 'starts', 'exact', 'regex']

export async function saveAutoResponse(guild: Guild, id: unknown, raw: unknown): Promise<AutoResponseConfig> {
  const input = object(raw)
  const { autoResponses } = await getConfig(guild.id)
  const now = autoResponses.find((r) => r.id === id)
  if (id !== null && !now) throw new SettingError('That auto response no longer exists.')
  if (!now && autoResponses.length >= MAX_RESPONSES) throw new SettingError(`A server can have at most ${MAX_RESPONSES} auto responses.`)

  const value = <K extends keyof AutoResponseConfig>(key: K, fallback: AutoResponseConfig[K]) => (key in input ? input[key] : (now?.[key] ?? fallback))
  const trigger = String(value('trigger', '')).trim()
  if (!trigger || trigger.length > MAX_TRIGGER) throw new SettingError(`The trigger has to be 1 to ${MAX_TRIGGER} characters.`)
  const match = value('match', 'contains') as MatchKind
  if (!MATCHES.includes(match)) throw new SettingError('Choose how the trigger is matched.')
  if (match === 'regex') checkPattern(trigger)
  // In a regex, \\d and \\D are opposites.
  const plain = (t: string) => (match === 'regex' ? t : t.toLowerCase())
  const same = autoResponses.find((r) => r.id !== now?.id && r.match === match && plain(r.trigger) === plain(trigger))
  if (same) throw new SettingError(`There already is an auto response for "${trigger}".`)

  const next = {
    trigger,
    match,
    message: parseSpec(value('message', textMessage('')), 'autoresponder'),
    reply: value('reply', true) === true,
    deleteTrigger: value('deleteTrigger', false) === true,
    cooldown: whole(value('cooldown', 0), 0, 86_400, 'The cooldown'),
    channelIds: strings(value('channelIds', []), 50).filter((c) => guild.channels.cache.has(c)),
    enabled: value('enabled', true) === true,
  }
  const data = { ...next, message: json(next.message), channelIds: json(next.channelIds) }
  const row = await saved(guild, now ? prisma.autoResponse.update({ where: { id: now.id }, data }) : prisma.autoResponse.create({ data: { guildId: guild.id, ...data } }))
  return { id: row.id, ...next }
}

export async function deleteAutoResponse(guild: Guild, id: unknown): Promise<void> {
  if (typeof id !== 'number') throw new SettingError('Unknown auto response.')
  await saved(guild, prisma.autoResponse.deleteMany({ where: { id, guildId: guild.id } }))
}
