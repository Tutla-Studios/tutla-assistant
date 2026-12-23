/** Server settings and who may change them. Used by the dashboard and the bot. */
import { PermissionFlagsBits, PermissionsBitField, type Guild } from 'discord.js'
import { prisma } from '@/lib/database/prisma'
import { cached } from '@/lib/database/redis'
import { getDiscordClient, isDiscordReady } from './bot'
import { findTutlaUser, guildsForUser, type LinkedAccount } from '@/lib/account/account'
import { serverSettings } from '@/systems/settings'
import { SettingError, type ServerSettingBuilder, type SettingValue } from '@/systems/settings/builder'

/** `admin` can change settings and the team, `team` can change settings. */
export type ServerAccess = 'admin' | 'team' | null

const MEMBER_TTL = 60
const MANAGE = [PermissionFlagsBits.Administrator, PermissionFlagsBits.ManageGuild]

const canManage = (permissions: string) => new PermissionsBitField(BigInt(permissions)).any(MANAGE)

/** A server the bot is in, or undefined. */
export function botGuild(guildId: string): Guild | undefined {
  return isDiscordReady() ? getDiscordClient().guilds.cache.get(guildId) : undefined
}

/** A member's permissions, asked from Discord (cached for a minute). Null when they aren't in the server. */
async function memberPermissions(guild: Guild, discordId: string): Promise<string | null> {
  return cached(`discord:member:${guild.id}:${discordId}`, MEMBER_TTL, async () => {
    try {
      // Without `force` this could be stale: member updates aren't sent to bots without the members intent.
      const member = await guild.members.fetch({ user: discordId, force: true })
      return member.permissions.bitfield.toString()
    } catch (err) {
      if ((err as { code?: number }).code === 10007 || (err as { code?: number }).code === 10013) return null // unknown member/user
      throw err
    }
  })
}

/** What a Tutla account may do in a server the bot is in. Check this before every change. */
export async function serverAccess(guild: Guild, account: LinkedAccount): Promise<ServerAccess> {
  if (account.discord) {
    if (guild.ownerId === account.discord.id) return 'admin'
    const permissions = await memberPermissions(guild, account.discord.id)
    if (permissions && canManage(permissions)) return 'admin'
  }
  const member = await prisma.serverTeamMember.findUnique({
    where: { guildId_accountId: { guildId: guild.id, accountId: account.id } },
  })
  return member ? 'team' : null
}

export interface ServerSummary {
  id: string
  name: string
  icon: string | null
  memberCount: number | null
  onlineCount: number | null
  access: ServerAccess
  /** False when the bot lacks the Administrator permission there. */
  botIsAdmin: boolean
}

export interface ServerList {
  /** Servers both the user and the bot are in, and servers they are on the team of. */
  servers: ServerSummary[]
  /** Servers the user manages that the bot isn't in. */
  addable: Omit<ServerSummary, 'access' | 'botIsAdmin'>[]
  /** Discord wouldn't list the user's servers; they should reconnect. */
  discordUnavailable: boolean
  botOnline: boolean
}

const botIsAdmin = (guild: Guild) => !!guild.members.me?.permissions.has(PermissionFlagsBits.Administrator)

export async function listServers(account: LinkedAccount, { fresh = false } = {}): Promise<ServerList> {
  const [guilds, teams] = await Promise.all([
    account.discord ? guildsForUser(account.id, { fresh }) : [],
    prisma.serverTeamMember.findMany({ where: { accountId: account.id }, select: { guildId: true } }),
  ])
  const botOnline = isDiscordReady()
  const teamIds = new Set(teams.map((t) => t.guildId))
  const servers: ServerSummary[] = []
  const addable: ServerList['addable'] = []

  for (const g of guilds ?? []) {
    const manages = g.owner || canManage(g.permissions)
    const info = { id: g.id, name: g.name, icon: g.icon, memberCount: g.memberCount, onlineCount: g.onlineCount }
    const guild = botGuild(g.id)
    if (guild) {
      servers.push({ ...info, access: manages ? 'admin' : teamIds.has(g.id) ? 'team' : null, botIsAdmin: botIsAdmin(guild) })
    } else if (manages && botOnline) {
      addable.push(info)
    }
    teamIds.delete(g.id)
  }
  // Team members don't have to be in the server, or even have Discord.
  for (const id of teamIds) {
    const guild = botGuild(id)
    if (!guild) continue
    servers.push({
      id,
      name: guild.name,
      icon: guild.iconURL(),
      memberCount: guild.memberCount,
      onlineCount: null,
      access: 'team',
      botIsAdmin: botIsAdmin(guild),
    })
  }

  const rank = (s: ServerSummary) => (s.access === 'admin' ? 0 : s.access === 'team' ? 1 : 2)
  servers.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name))
  addable.sort((a, b) => a.name.localeCompare(b.name))
  return { servers, addable, discordUnavailable: guilds === null, botOnline }
}

// ── settings ─────────────────────────────────────────────────────────────────

const setting = (key: string): ServerSettingBuilder => {
  const found = serverSettings.find((s) => s.key === key)
  if (!found) throw new SettingError('Unknown setting.')
  return found
}

export async function getSettings(guildId: string): Promise<Record<string, SettingValue>> {
  const rows = await prisma.serverSetting.findMany({ where: { guildId } })
  return Object.fromEntries(rows.map((r) => [r.key, r.value as SettingValue]))
}

/** Check and save a setting. Throws SettingError when the value can't be used. */
export async function saveSetting(guild: Guild, key: string, raw: unknown): Promise<SettingValue> {
  const value = await setting(key).parse(raw, guild)
  await prisma.serverSetting.upsert({
    where: { guildId_key: { guildId: guild.id, key } },
    update: { value },
    create: { guildId: guild.id, key, value },
  })
  return value
}

export async function resetSetting(guildId: string, key: string): Promise<void> {
  setting(key)
  await prisma.serverSetting.deleteMany({ where: { guildId, key } })
}

// ── team ─────────────────────────────────────────────────────────────────────

const MAX_TEAM = 25

export interface TeamMember {
  id: string
  username: string
  name: string
  avatarUrl: string | null
}

export async function listTeam(guildId: string): Promise<TeamMember[]> {
  const rows = await prisma.serverTeamMember.findMany({
    where: { guildId },
    orderBy: { createdAt: 'asc' },
    select: { account: { select: { id: true, username: true, name: true, avatarUrl: true } } },
  })
  return rows.map((r) => r.account)
}

/** Add a Tutla account by username. They don't need Discord, or to have signed in here before. */
export async function addTeamMember(guildId: string, rawUsername: string): Promise<void> {
  const username = rawUsername.trim().replace(/^@/, '')
  if (!username || username.length > 64) throw new SettingError('Enter a Tutla username.')
  if ((await prisma.serverTeamMember.count({ where: { guildId } })) >= MAX_TEAM) {
    throw new SettingError(`A team can have at most ${MAX_TEAM} members.`)
  }
  const user = await findTutlaUser(username)
  if (!user) throw new SettingError(`There is no Tutla account called "${username}".`)

  const { id, name, avatarUrl, premiumTier } = user
  const profile = { username: user.username, name, avatarUrl, premiumTier }
  await prisma.tutlaAccount.upsert({ where: { id }, update: profile, create: { id, ...profile } })
  await prisma.serverTeamMember.upsert({
    where: { guildId_accountId: { guildId, accountId: id } },
    update: {},
    create: { guildId, accountId: id },
  })
}

export async function removeTeamMember(guildId: string, accountId: string): Promise<void> {
  await prisma.serverTeamMember.deleteMany({ where: { guildId, accountId } })
}

