/**
 * The last messages of members, kept in memory so a case can save what they wrote before it: the last
 * five in each channel, and what they deleted in the last 30 minutes.
 */
import type { Message, PartialMessage } from 'discord.js'
import type { HistoryMessage } from './types'

const PER_CHANNEL = 5
const MOST = 25
const DELETED_FOR = 30 * 60_000
/** Forget members who wrote nothing for this long. */
const IDLE = 2 * 3_600_000

interface Kept extends HistoryMessage {
  id: string
}

const globalForHistory = globalThis as unknown as { modHistory?: Map<string, Kept[]> }
const kept: Map<string, Kept[]> = (globalForHistory.modHistory ??= new Map())
const key = (guildId: string, userId: string) => `${guildId}:${userId}`

function sweep() {
  const now = Date.now()
  for (const [k, list] of kept) if (!list.some((m) => now - Date.parse(m.at) < IDLE)) kept.delete(k)
}

export function rememberMessage(message: Message<true>) {
  if (message.author.bot || !message.content) return
  const k = key(message.guildId, message.author.id)
  const list = kept.get(k) ?? []
  list.push({ id: message.id, channelId: message.channelId, content: message.content.slice(0, 1000), at: new Date().toISOString() })
  // Keep the last few of each channel, and not too many in all.
  const counts = new Map<string, number>()
  const trimmed = list.reverse().filter((m) => {
    if (m.deleted) return Date.now() - Date.parse(m.at) < DELETED_FOR
    const n = (counts.get(m.channelId) ?? 0) + 1
    counts.set(m.channelId, n)
    return n <= PER_CHANNEL
  }).slice(0, MOST).reverse()
  kept.set(k, trimmed)
  if (kept.size > 50_000) sweep()
}

export function rememberDeleted(message: Message | PartialMessage, keepDeleted: boolean) {
  if (!message.guildId || !message.author) return
  const list = kept.get(key(message.guildId, message.author.id))
  const found = list?.find((m) => m.id === message.id)
  if (!found) return
  if (keepDeleted) {
    found.deleted = true
    found.at = new Date().toISOString()
  } else list!.splice(list!.indexOf(found), 1)
}

/** What a member wrote lately, oldest first. */
export function historyOf(guildId: string, userId: string, withDeleted: boolean): HistoryMessage[] {
  const now = Date.now()
  return (kept.get(key(guildId, userId)) ?? [])
    .filter((m) => !m.deleted || (withDeleted && now - Date.parse(m.at) < DELETED_FOR))
    .map(({ channelId, content, at, deleted }) => ({ channelId, content, at, ...(deleted ? { deleted } : {}) }))
}

/** Their last message that wasn't deleted, as proof when the moderator gave none. */
export function lastMessage(guildId: string, userId: string): { content: string; url: string } | null {
  const list = (kept.get(key(guildId, userId)) ?? []).filter((m) => !m.deleted)
  const last = list.at(-1)
  return last ? { content: last.content, url: `https://discord.com/channels/${guildId}/${last.channelId}/${last.id}` } : null
}
