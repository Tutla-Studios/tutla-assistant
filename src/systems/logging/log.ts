/** Getting log entries to the right channel. */
import { AttachmentBuilder, AuditLogEvent, EmbedBuilder, PermissionFlagsBits, type Guild, type GuildAuditLogsEntry, type GuildTextBasedChannel, type User } from 'discord.js'
import { getConfig } from '@/systems/shared/config'
import { field } from '@/bot/helpers/embeds'
import { NO_PINGS } from '@/bot/helpers/replies'
import { wait } from '@/bot/helpers/timing'
import { eventSetting, findLogEvent } from './events'

export const GREEN = 0x4caf7d
export const RED = 0xd95757
export const AMBER = 0xd9a441
export const BLUE = 0x5b8def

// ── where to ─────────────────────────────────────────────────────────────────

const warmed = new Set<string>()

/** The channel an event is logged to in a server, or null when it isn't. `about` is the channel it happened in. */
export async function target(guild: Guild, key: string, about?: { id: string; parentId?: string | null } | null): Promise<GuildTextBasedChannel | null> {
  const event = findLogEvent(key)
  const { logging } = await getConfig(guild.id)
  const setting = event ? eventSetting(event, logging.events) : 'off'
  const id = setting === 'off' ? null : setting === 'on' ? logging.channelId : setting
  if (!id) return null
  if (about && [about.id, about.parentId].some((x) => x && logging.ignoredChannels.includes(x))) return null
  if (!warmed.has(guild.id)) {
    // Discord only sends what something is after a change. Knowing every member is what makes it
    // possible to say what they were before.
    warmed.add(guild.id)
    if (guild.memberCount <= 50_000) void guild.members.fetch().catch(() => null)
  }
  const channel = guild.channels.cache.get(id)
  if (!channel?.isTextBased() || !guild.members.me) return null
  return channel.permissionsFor(guild.members.me)?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.EmbedLinks]) ? channel : null
}

// ── sending ──────────────────────────────────────────────────────────────────

export interface Entry {
  title: string
  color: number
  /** Who it is about. Their name and avatar are on the entry. */
  user?: User | null
  description?: string
  fields?: ReturnType<typeof field>[]
  image?: string
  files?: AttachmentBuilder[]
  /** IDs, for the footer. */
  ids?: Record<string, string | null | undefined>
}

interface Waiting { embeds: EmbedBuilder[]; files: AttachmentBuilder[] }

/** Entries waiting to be sent, per channel: Discord takes 10 embeds a message, and only a few messages a second. */
const queue = new Map<string, Waiting[]>()
const MAX_WAITING = 200

function push(channel: GuildTextBasedChannel, item: Waiting) {
  const list = queue.get(channel.id)
  if (list) {
    if (list.length < MAX_WAITING) list.push(item)
    return
  }
  queue.set(channel.id, [item])
  void drain(channel)
}

async function drain(channel: GuildTextBasedChannel) {
  const list = queue.get(channel.id)!
  while (list.length) {
    await wait(700)
    const batch: Waiting = { embeds: [], files: [] }
    let length = 0
    while (list.length && batch.embeds.length < 10) {
      const next = list[0]
      const size = next.embeds[0].length
      // 6000 characters for all embeds of a message together. Files get a message of their own, so their names can't clash.
      if (batch.embeds.length && (length + size > 6000 || next.files.length || batch.files.length)) break
      batch.embeds.push(...next.embeds)
      batch.files.push(...next.files)
      length += size
      list.shift()
    }
    await channel.send({ ...batch, allowedMentions: NO_PINGS }).catch((err: Error) => console.warn(`Can't log in #${channel.name} (${channel.guild.name}):`, err.message))
  }
  queue.delete(channel.id)
}

/** Post a log entry in a channel from `target`. */
export async function post(channel: GuildTextBasedChannel, e: Entry): Promise<void> {
  const { largeAvatars } = (await getConfig(channel.guild.id)).logging
  const embed = new EmbedBuilder().setTitle(e.title).setColor(e.color).setTimestamp()
  if (e.user) {
    const avatar = e.user.displayAvatarURL({ size: largeAvatars ? 512 : 256 })
    embed.setAuthor({ name: `${e.user.displayName} (${e.user.tag})`.slice(0, 256), iconURL: avatar })
    if (largeAvatars && !e.image) embed.setImage(avatar)
    else embed.setThumbnail(avatar)
  }
  if (e.image) embed.setImage(e.image)
  if (e.description) embed.setDescription(e.description.slice(0, 4000))
  if (e.fields?.length) embed.addFields(e.fields.slice(0, 25))
  const ids = Object.entries({ User: e.user?.id, ...e.ids }).filter(([, id]) => id)
  if (ids.length) embed.setFooter({ text: ids.map(([name, id]) => `${name} ID: ${id}`).join(' · ') })
  push(channel, { embeds: [embed], files: e.files ?? [] })
}

// ── who did it ───────────────────────────────────────────────────────────────

interface AuditEntry {
  action: AuditLogEvent
  targetId: string | null
  entry: GuildAuditLogsEntry
  at: number
}

/** The newest audit log entries of each server. They arrive around the same time as the event itself. */
const recent = new Map<string, AuditEntry[]>()
const KEEP_MS = 15_000

export function rememberAudit(guild: Guild, entry: GuildAuditLogsEntry) {
  const now = Date.now()
  const list = (recent.get(guild.id) ?? []).filter((e) => now - e.at < KEEP_MS)
  list.push({ action: entry.action, targetId: entry.targetId, entry, at: now })
  recent.set(guild.id, list.slice(-200))
}

/** The audit log entry for something that just happened, or null. Waits a moment for it to arrive. */
export async function audit(guild: Guild, actions: AuditLogEvent | AuditLogEvent[], targetId: string | null, matches: (e: GuildAuditLogsEntry) => boolean = () => true): Promise<GuildAuditLogsEntry | null> {
  if (!guild.members.me?.permissions.has(PermissionFlagsBits.ViewAuditLog)) return null
  const wanted = Array.isArray(actions) ? actions : [actions]
  for (let tries = 0; tries < 5; tries++) {
    const found = recent.get(guild.id)?.findLast((e) => wanted.includes(e.action) && (targetId === null || e.targetId === targetId) && Date.now() - e.at < KEEP_MS && matches(e.entry))
    if (found) return found.entry
    await wait(350)
  }
  return null
}

/** "By" and "Reason" fields, when they are known. */
export function by(entry: GuildAuditLogsEntry | null): ReturnType<typeof field>[] {
  if (!entry?.executorId) return []
  return [field('By', `<@${entry.executorId}>`), ...(entry.reason ? [field('Reason', entry.reason, false)] : [])]
}

/** Who did it, to show on entries that aren't about a member. */
export async function doer(guild: Guild, entry: GuildAuditLogsEntry | null): Promise<User | null> {
  return entry?.executorId ? guild.client.users.fetch(entry.executorId).catch(() => null) : null
}

/** Fields for what changed, as "old → new". */
export function changes(list: [label: string, before: unknown, after: unknown][]): ReturnType<typeof field>[] {
  const show = (v: unknown) => (v === null || v === undefined || v === '' ? 'none' : v === true ? 'yes' : v === false ? 'no' : String(v).slice(0, 450))
  return list.filter(([, a, b]) => show(a) !== show(b)).map(([label, a, b]) => field(label, `${show(a)} → ${show(b)}`, false))
}
