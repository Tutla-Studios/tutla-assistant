/** Who may control the music, and what may not be played: the DJ role and the music blacklist of a server. */
import type { Guild, GuildMember } from 'discord.js'
import { prisma } from '@/lib/database/prisma'
import { CommandError } from '@/bot/helpers/errors'
import { SettingError } from '@/systems/settings/builder'
import { json, knownRoles, line, object, oneOf, whole } from '@/systems/shared/input'
import { managesServer } from '@/systems/staff/staff'
import type { MusicPlayer, QueuedTrack } from './player'
import type { Track } from './sources'
import type { MusicBlockView, MusicRules } from './types'

export const DEFAULT_MUSIC_RULES: MusicRules = { djRoleIds: [], djMode: 'controls', ownSkip: true, maxPerUser: 0, maxMinutes: 0 }

interface Loaded {
  rules: MusicRules
  blocks: MusicBlockView[]
}

const globalForMusic = globalThis as unknown as { musicRules?: Map<string, Promise<Loaded>> }
const cache = (globalForMusic.musicRules ??= new Map())

const list = (raw: unknown) => (Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : [])

export function musicRules(guildId: string): Promise<Loaded> {
  let loaded = cache.get(guildId)
  if (!loaded) {
    loaded = Promise.all([prisma.musicConfig.findUnique({ where: { guildId } }), prisma.musicBlock.findMany({ where: { guildId }, orderBy: { id: 'desc' } })]).then(([c, blocks]) => ({
      rules: c ? { djRoleIds: list(c.djRoleIds), djMode: c.djMode as MusicRules['djMode'], ownSkip: c.ownSkip, maxPerUser: c.maxPerUser, maxMinutes: c.maxMinutes } : DEFAULT_MUSIC_RULES,
      blocks: blocks.map((b) => ({ id: b.id, kind: b.kind as MusicBlockView['kind'], value: b.value, label: b.label, reason: b.reason, byId: b.byId, createdAt: b.createdAt.toISOString() })),
    }))
    cache.set(guildId, loaded)
    loaded.catch(() => cache.delete(guildId))
  }
  return loaded
}

const forget = (guildId: string) => void cache.delete(guildId)

/** A DJ: has a DJ role, or there are none, or manages the server, or is alone with the bot. */
export async function isDj(member: GuildMember, player?: MusicPlayer | null): Promise<boolean> {
  const { rules } = await musicRules(member.guild.id)
  if (!rules.djRoleIds.length || managesServer(member) || member.roles.cache.hasAny(...rules.djRoleIds)) return true
  return !!player && player.listeningIn.members.filter((m) => !m.user.bot).size === 1 && player.listeningIn.members.has(member.id)
}

/** Throws when the member may not use this control. */
export async function mayControl(member: GuildMember, player: MusicPlayer, what: string): Promise<void> {
  const { rules } = await musicRules(member.guild.id)
  if (rules.djMode === 'off' || (await isDj(member, player))) return
  if (what === 'skip' && rules.ownSkip && player.current?.requestedBy === member.id) return
  throw new CommandError(`Only DJs can ${what === 'toggle' ? 'pause' : what} the music here.`)
}

/** A YouTube or Spotify song, by what stays the same in its links. */
export function songKey(raw: string): string {
  const text = raw.trim()
  const yt = text.match(/(?:youtu\.be\/|[?&]v=|\/shorts\/|\/embed\/)([\w-]{11})/)?.[1]
  if (yt) return `yt:${yt}`
  const sp = text.match(/open\.spotify\.com\/(?:intl-\w+\/)?track\/(\w+)/)?.[1]
  if (sp) return `sp:${sp}`
  if (/^[\w-]{11}$/.test(text)) return `yt:${text}`
  return text.toLowerCase()
}

const blockedBy = (blocks: MusicBlockView[], t: Track) => {
  const keys = [songKey(t.url), t.videoId ? `yt:${t.videoId}` : ''].filter(Boolean)
  const title = `${t.title} ${t.artist}`.toLowerCase()
  return blocks.find((b) => (b.kind === 'song' && keys.includes(b.value)) || (b.kind === 'word' && title.includes(b.value)))
}

/** The songs that may be added, or an error saying why none may. */
export async function allowedTracks(member: GuildMember, player: MusicPlayer | null, tracks: Track[]): Promise<{ tracks: Track[]; removed: number }> {
  const { rules, blocks } = await musicRules(member.guild.id)
  if (blocks.some((b) => b.kind === 'user' && b.value === member.id)) throw new CommandError("You can't play music in this server.")
  if (rules.djMode === 'all' && !(await isDj(member, player))) throw new CommandError('Only DJs can play music here.')
  let ok = tracks.filter((t) => !blockedBy(blocks, t))
  if (rules.maxMinutes) ok = ok.filter((t) => t.duration === null || t.duration <= rules.maxMinutes * 60)
  if (rules.maxPerUser && !(await isDj(member, player))) {
    const queued = (player?.queue ?? []).filter((q: QueuedTrack) => q.requestedBy === member.id).length
    ok = ok.slice(0, Math.max(0, rules.maxPerUser - queued))
    if (!ok.length && tracks.length) throw new CommandError(`You can have at most ${rules.maxPerUser} songs in the queue.`)
  }
  if (!ok.length) throw new CommandError(tracks.length === 1 ? "That song can't be played here." : "None of those songs can be played here.")
  return { tracks: ok, removed: tracks.length - ok.length }
}

// ── changing ────────────────────────────────────────────────────────────────

export async function saveMusicRules(guild: Guild, raw: unknown): Promise<void> {
  const r = object(raw)
  const data = {
    djRoleIds: json(knownRoles(guild, r.djRoleIds)),
    djMode: oneOf(r.djMode, ['off', 'controls', 'all'], 'Choose what only DJs may do.'),
    ownSkip: r.ownSkip === true,
    maxPerUser: whole(r.maxPerUser ?? 0, 0, 500, 'The most songs of one member'),
    maxMinutes: whole(r.maxMinutes ?? 0, 0, 1440, 'The longest song'),
  }
  await prisma.musicConfig.upsert({ where: { guildId: guild.id }, update: data, create: { guildId: guild.id, ...data } })
  forget(guild.id)
}

const MAX_BLOCKS = 500

export async function addBlock(guild: Guild, kind: unknown, raw: unknown, reason: unknown, byId: string | null, label = ''): Promise<void> {
  const k = oneOf(kind, ['user', 'song', 'word'], 'Choose what to block.')
  const text = line(raw, 1, 300, k === 'word' ? 'The word' : k === 'user' ? 'The member' : 'The song')
  let value = text
  if (k === 'user') {
    value = text.match(/\d{15,21}/)?.[0] ?? ''
    if (!value) throw new SettingError('Give the ID or mention of the member.')
  }
  if (k === 'song') value = songKey(text)
  if (k === 'word') value = text.toLowerCase()
  if ((await prisma.musicBlock.count({ where: { guildId: guild.id } })) >= MAX_BLOCKS) throw new SettingError(`The blacklist can have at most ${MAX_BLOCKS} entries.`)
  await prisma.musicBlock.upsert({
    where: { guildId_kind_value: { guildId: guild.id, kind: k, value } },
    update: { reason: typeof reason === 'string' ? reason.slice(0, 300) : '' },
    create: { guildId: guild.id, kind: k, value, label: (label || text).slice(0, 200), reason: typeof reason === 'string' ? reason.slice(0, 300) : '', byId },
  })
  forget(guild.id)
}

export async function removeBlock(guild: Guild, id: number): Promise<void> {
  await prisma.musicBlock.deleteMany({ where: { guildId: guild.id, id: Number(id) } })
  forget(guild.id)
}

/** Take blocked songs out of the queue, after something was added to the blacklist. */
export async function cleanQueue(guildId: string, player: MusicPlayer | undefined): Promise<number> {
  if (!player) return 0
  const { blocks } = await musicRules(guildId)
  const users = new Set(blocks.filter((b) => b.kind === 'user').map((b) => b.value))
  const before = player.queue.length
  const keep = player.queue.filter((t) => !blockedBy(blocks, t) && !users.has(t.requestedBy))
  player.queue.splice(0, player.queue.length, ...keep)
  return before - keep.length
}
