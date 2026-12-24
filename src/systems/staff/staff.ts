/** Who is staff in a server, and what they may do. Used by the bot's commands and by the dashboard. */
import { PermissionFlagsBits, type Guild, type GuildMember } from 'discord.js'
import { prisma } from '@/lib/database/prisma'
import { cached } from '@/lib/database/redis'
import { ALL_STAFF_PERMISSIONS, staffPermissions, type StaffPermission } from './permissions'
import { withDefaults, type StaffSettings } from './types'

const TTL = 60

export interface StaffRoleSetup {
  roleId: string
  permissions: StaffPermission[]
  rank: number
  ladder: boolean
  parentIds: string[]
  promoteAt: number | null
  keepAt: number | null
  approval: boolean
  quota: Record<string, number>
  branch: string
}

export interface StaffSetup {
  /** Most senior first. */
  roles: StaffRoleSetup[]
  /** What linked team members may do. */
  teamPermissions: StaffPermission[]
  ownerOnly: boolean
  settings: StaffSettings
  state: Record<string, string>
}

const numbers = (raw: unknown): Record<string, number> =>
  raw && typeof raw === 'object' ? Object.fromEntries(Object.entries(raw).filter(([, v]) => typeof v === 'number' && v > 0)) : {}

async function load(guildId: string): Promise<StaffSetup> {
  const [roles, config] = await Promise.all([
    prisma.staffRole.findMany({ where: { guildId }, orderBy: [{ rank: 'desc' }, { createdAt: 'asc' }] }),
    prisma.staffConfig.findUnique({ where: { guildId } }),
  ])
  return {
    roles: roles.map((r) => ({
      roleId: r.roleId,
      permissions: staffPermissions(r.permissions),
      rank: r.rank,
      ladder: r.ladder,
      parentIds: Array.isArray(r.parentIds) ? r.parentIds.filter((x): x is string => typeof x === 'string') : [],
      promoteAt: r.promoteAt,
      keepAt: r.keepAt,
      approval: r.approval,
      quota: numbers(r.quota),
      branch: r.branch,
    })),
    teamPermissions: config?.teamPermissions == null ? ALL_STAFF_PERMISSIONS : staffPermissions(config.teamPermissions),
    ownerOnly: config?.ownerOnly ?? false,
    settings: withDefaults(config?.settings),
    state: (config?.state as Record<string, string> | null) ?? {},
  }
}

// Kept in memory like src/systems/shared/config.ts: the bot and the dashboard run in one process.
const globalForStaff = globalThis as unknown as { staffSetups?: Map<string, Promise<StaffSetup>> }
const setups = (globalForStaff.staffSetups ??= new Map())

/** The staff roles and settings of a server. */
export function staffSetup(guildId: string): Promise<StaffSetup> {
  let setup = setups.get(guildId)
  if (!setup) {
    setup = load(guildId)
    setups.set(guildId, setup)
    setup.catch(() => setups.delete(guildId))
  }
  return setup
}

/** Call after changing a server's staff roles or settings. */
export const forgetStaffSetup = async (guildId: string) => void setups.delete(guildId)

/** True for the owner and for members who can manage the server: they may do everything. */
export const managesServer = (member: GuildMember) =>
  member.id === member.guild.ownerId || member.permissions.any([PermissionFlagsBits.Administrator, PermissionFlagsBits.ManageGuild])

/** Whether the Discord user is on the server's team through a connected Tutla account. */
async function onTeam(guildId: string, discordId: string): Promise<boolean> {
  // The key is also deleted by addTeamMember and removeTeamMember.
  return cached(`staff:team:${guildId}:${discordId}`, TTL, async () =>
    !!(await prisma.serverTeamMember.findFirst({ where: { guildId, account: { discordId } }, select: { guildId: true } })),
  )
}

export interface StaffStatus {
  /** Has a staff role, is on the team, or manages the server. */
  staff: boolean
  /** Only manages the server, without a staff role or being on the team. */
  adminOnly: boolean
  permissions: Set<StaffPermission>
  /** The staff roles they have, most senior first. */
  roleIds: string[]
}

/** Probation and onboarding limit what someone may do. Cached shortly, as it is asked for every command. */
async function limited(guildId: string, userId: string): Promise<boolean> {
  return cached(`staff:limited:${guildId}:${userId}`, TTL, async () => {
    const { settings } = await staffSetup(guildId)
    if (!settings.enabled) return false
    const row = await prisma.staffMember.findUnique({ where: { guildId_userId: { guildId, userId } }, select: { probationUntil: true, onboardedAt: true } })
    if (!row) return false
    const onboarding = settings.onboarding.enabled && (settings.onboarding.checklist.length > 0 || settings.onboarding.quiz.length > 0) && !row.onboardedAt
    return onboarding || (!!row.probationUntil && row.probationUntil > new Date())
  })
}

export const limitedKey = (guildId: string, userId: string) => `staff:limited:${guildId}:${userId}`

/** Whether a member is staff, and what they may do. */
export async function staffStatus(member: GuildMember): Promise<StaffStatus> {
  const setup = await staffSetup(member.guild.id)
  const roles = setup.roles.filter((r) => member.roles.cache.has(r.roleId))
  const roleIds = roles.map((r) => r.roleId)
  if (managesServer(member)) return { staff: true, adminOnly: !roles.length, permissions: new Set(ALL_STAFF_PERMISSIONS), roleIds }
  let permissions = new Set(roles.flatMap((r) => r.permissions))
  const team = await onTeam(member.guild.id, member.id)
  if (team) for (const p of setup.teamPermissions) permissions.add(p)
  const staff = team || roles.length > 0
  if (staff && !team && (await limited(member.guild.id, member.id))) {
    permissions = new Set([...permissions].filter((p) => setup.settings.onboarding.probationPermissions.includes(p)))
  }
  return { staff, adminOnly: false, permissions, roleIds }
}

/** Whether a member may do something as staff. */
export async function staffCheck(member: GuildMember, permission: StaffPermission): Promise<boolean> {
  return (await staffStatus(member)).permissions.has(permission)
}

/** Every staff role a member has is one of these. */
export const isStaffRole = (setup: StaffSetup, roleId: string) => setup.roles.some((r) => r.roleId === roleId)

const memberFetches = new Map<string, number>()

/** The members of a server, fetched from Discord at most every 10 minutes. */
export async function allMembers(guild: Guild): Promise<GuildMember[]> {
  const last = memberFetches.get(guild.id) ?? 0
  if (Date.now() - last > 10 * 60_000) {
    memberFetches.set(guild.id, Date.now())
    await guild.members.fetch().catch((err) => console.warn(`Can't list the members of ${guild.name}:`, (err as Error).message))
  }
  return [...guild.members.cache.values()]
}

/** The Discord IDs of team members with a connected Discord account. */
export async function teamDiscordIds(guildId: string): Promise<string[]> {
  const rows = await prisma.serverTeamMember.findMany({ where: { guildId }, select: { account: { select: { discordId: true } } } })
  return rows.map((r) => r.account.discordId).filter((x): x is string => !!x)
}

/** Everyone who is staff: members with a staff role, and team members in the server. Not admins without either. */
export async function staffMembers(guild: Guild): Promise<GuildMember[]> {
  const setup = await staffSetup(guild.id)
  const [members, team] = await Promise.all([allMembers(guild), teamDiscordIds(guild.id)])
  return members.filter((m) => !m.user.bot && (team.includes(m.id) || setup.roles.some((r) => m.roles.cache.has(r.roleId))))
}
