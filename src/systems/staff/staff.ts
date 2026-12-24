/** Who is staff in a server, and what they may do. Used by the bot's commands and by the dashboard. */
import { PermissionFlagsBits, type GuildMember } from 'discord.js'
import { prisma } from '@/lib/database/prisma'
import { cacheDelete, cached } from '@/lib/database/redis'
import { ALL_STAFF_PERMISSIONS, staffPermissions, type StaffPermission } from './permissions'

const TTL = 60

export interface StaffRoleView {
  roleId: string
  permissions: StaffPermission[]
}

export interface StaffSetup {
  roles: StaffRoleView[]
  /** What linked team members may do. */
  teamPermissions: StaffPermission[]
  ownerOnly: boolean
}

const setupKey = (guildId: string) => `staff:setup:${guildId}`

/** The staff roles and settings of a server, cached for a minute. */
export function staffSetup(guildId: string): Promise<StaffSetup> {
  return cached(setupKey(guildId), TTL, async () => {
    const [roles, config] = await Promise.all([
      prisma.staffRole.findMany({ where: { guildId }, orderBy: { createdAt: 'asc' } }),
      prisma.staffConfig.findUnique({ where: { guildId } }),
    ])
    return {
      roles: roles.map((r) => ({ roleId: r.roleId, permissions: staffPermissions(r.permissions) })),
      teamPermissions: config?.teamPermissions == null ? ALL_STAFF_PERMISSIONS : staffPermissions(config.teamPermissions),
      ownerOnly: config?.ownerOnly ?? false,
    }
  })
}

/** Call after changing a server's staff roles or settings. */
export const forgetStaffSetup = (guildId: string) => cacheDelete(setupKey(guildId))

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
  permissions: Set<StaffPermission>
  /** The staff roles they have. */
  roleIds: string[]
}

/** Whether a member is staff, and what they may do. */
export async function staffStatus(member: GuildMember): Promise<StaffStatus> {
  if (managesServer(member)) return { staff: true, permissions: new Set(ALL_STAFF_PERMISSIONS), roleIds: [] }
  const setup = await staffSetup(member.guild.id)
  const roles = setup.roles.filter((r) => member.roles.cache.has(r.roleId))
  const permissions = new Set(roles.flatMap((r) => r.permissions))
  const team = await onTeam(member.guild.id, member.id)
  if (team) for (const p of setup.teamPermissions) permissions.add(p)
  return { staff: team || roles.length > 0, permissions, roleIds: roles.map((r) => r.roleId) }
}

/** Whether a member may do something as staff. */
export async function staffCheck(member: GuildMember, permission: StaffPermission): Promise<boolean> {
  return (await staffStatus(member)).permissions.has(permission)
}
