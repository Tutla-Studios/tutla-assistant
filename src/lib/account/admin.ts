/** What staff can do, from /panel and from the admin panel of the website. Whoever calls this checks the level. */
import type { Client } from 'discord.js'
import { SettingError } from '@/systems/settings/builder'
import { EDITABLE, type EditableField } from './admin-levels'
import { prisma } from '@/lib/database/prisma'

const MAX_NUMBER = 2_000_000_000

export const isEditable = (field: unknown): field is EditableField => typeof field === 'string' && Object.hasOwn(EDITABLE, field)

/** Change something about a user of the bot. `by` is written to the log. */
export async function editUser(userId: string, field: EditableField, raw: unknown, by: string): Promise<number | boolean> {
  if (!/^\d{15,21}$/.test(userId)) throw new SettingError("That isn't a Discord user ID.")
  let value: number | boolean
  if (field === 'premium' || field === 'banned') {
    if (!/^(true|false|1|0|yes|no)$/i.test(String(raw))) throw new SettingError(`${field} has to be true or false.`)
    value = /^(true|1|yes)$/i.test(String(raw))
  } else {
    value = typeof raw === 'string' && !raw.trim() ? NaN : Number(raw)
    if (!Number.isInteger(value) || Math.abs(value) > MAX_NUMBER) throw new SettingError(`${field} has to be a whole number.`)
  }
  await prisma.discordUser.upsert({ where: { id: userId }, update: { [field]: value }, create: { id: userId, [field]: value } })
  console.log(`Admin panel: ${by} set ${field} of ${userId} to ${value}`)
  return value
}

export interface BotStats {
  uptime: number
  ping: number
  memoryMb: number
  node: string
  servers: number
  members: number
  users: number
  accounts: number
}

export async function botStats(client: Client): Promise<BotStats> {
  const [users, accounts] = await Promise.all([prisma.discordUser.count(), prisma.tutlaAccount.count()])
  return {
    uptime: Math.round(process.uptime()),
    ping: client.ws.ping,
    memoryMb: Math.round(process.memoryUsage().rss / 1024 / 1024),
    node: process.version,
    servers: client.guilds.cache.size,
    members: client.guilds.cache.reduce((sum, g) => sum + g.memberCount, 0),
    users,
    accounts,
  }
}

export async function publishChangelog(version: unknown, body: unknown, by: string): Promise<void> {
  const v = typeof version === 'string' ? version.trim() : ''
  const b = typeof body === 'string' ? body.trim() : ''
  if (!v || v.length > 20) throw new SettingError('The version has to be 1 to 20 characters.')
  if (!b || b.length > 4000) throw new SettingError('The release notes have to be 1 to 4,000 characters.')
  await prisma.changelogEntry.create({ data: { version: v, body: b } })
  console.log(`Admin panel: ${by} published the release notes for ${v}`)
}

export interface AdminUser {
  id: string
  /** Null when Discord can't say. */
  name: string | null
  coins: number
  xp: number
  premium: boolean
  banned: boolean
  account: { username: string; permissionLevel: number; premiumTier: number } | null
}

const USERS_PER_PAGE = 20

/** People who have used the bot, the newest first. Looks for a Discord ID, or part of a Tutla or Discord username. */
export async function findUsers(client: Client | null, query: string, page: number): Promise<{ users: AdminUser[]; total: number; pages: number }> {
  const q = query.trim().replace(/^@/, '').slice(0, 64)
  const isId = /^\d{15,21}$/.test(q)
  let where = {}
  if (q) {
    const like = { contains: q, mode: 'insensitive' as const }
    const linked = await prisma.tutlaAccount.findMany({ where: { discordId: { not: null }, OR: [{ username: like }, { name: like }, { discordUsername: like }] }, select: { discordId: true }, take: 200 })
    const seen = client?.users.cache.filter((u) => u.username.toLowerCase().includes(q.toLowerCase())).map((u) => u.id) ?? []
    where = { id: { in: [...new Set([...(isId ? [q] : []), ...linked.map((l) => l.discordId!), ...seen])].slice(0, 500) } }
  }
  const total = await prisma.discordUser.count({ where })
  const pages = Math.max(1, Math.ceil(total / USERS_PER_PAGE))
  const at = Math.min(Math.max(1, Math.trunc(page) || 1), pages)
  const rows = await prisma.discordUser.findMany({ where, orderBy: [{ createdAt: 'desc' }, { id: 'asc' }], skip: (at - 1) * USERS_PER_PAGE, take: USERS_PER_PAGE })
  const accounts = await prisma.tutlaAccount.findMany({ where: { discordId: { in: rows.map((r) => r.id) } } })
  const names = await Promise.all(rows.map((r) => client?.users.fetch(r.id).catch(() => null) ?? null))
  const users = rows.map((r, i): AdminUser => {
    const a = accounts.find((x) => x.discordId === r.id)
    return { id: r.id, name: names[i]?.username ?? a?.discordUsername ?? null, coins: r.coins, xp: r.xp, premium: r.premium, banned: r.banned, account: a ? { username: a.username, permissionLevel: a.permissionLevel, premiumTier: a.premiumTier } : null }
  })
  // Somebody who hasn't used the bot yet can still be given premium, or be banned.
  if (isId && !users.length) {
    const found = await client?.users.fetch(q).catch(() => null)
    if (found) return { users: [{ id: q, name: found.username, coins: 0, xp: 0, premium: false, banned: false, account: null }], total: 1, pages: 1 }
  }
  return { users, total, pages }
}

export interface AdminServer {
  id: string
  name: string
  icon: string | null
  members: number
  ownerId: string
  joined: string
  isAdmin: boolean
}

export const listAllServers = (client: Client): AdminServer[] =>
  [...client.guilds.cache.values()]
    .sort((a, b) => b.memberCount - a.memberCount)
    .map((g) => ({ id: g.id, name: g.name, icon: g.iconURL({ size: 64 }), members: g.memberCount, ownerId: g.ownerId, joined: g.joinedAt?.toISOString() ?? new Date().toISOString(), isAdmin: !!g.members.me?.permissions.has('Administrator') }))

/** Exit. Docker's restart policy brings the app back up. */
export function restart(by: string) {
  console.warn(`Restart requested by ${by}`)
  setTimeout(() => process.exit(0), 1000)
}
