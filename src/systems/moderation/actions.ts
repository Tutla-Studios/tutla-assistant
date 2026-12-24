'use server'

/** What the moderation tabs of the dashboard can do. The checks are in change() and look(), and here. */
import type { Guild, GuildMember } from 'discord.js'
import { SettingError } from '@/systems/settings/builder'
import { staffCheck } from '@/systems/staff/staff'
import type { StaffPermission } from '@/systems/staff/permissions'
import { type ActionResult, change, look, type Looker, type LookResult } from '@/website/dashboard/change'
import { casesCsv, changeDuration, deleteCase, editReason, pardon, searchCases } from './cases'
import { saveCommandRules, saveModSettings } from './settings'
import type { CaseQuery, CaseView } from './types'

export async function updateModSettings(guildId: string, value: unknown): Promise<ActionResult> {
  return change(guildId, 'staffAdmin', (guild, viewer) => saveModSettings(guild, value, viewer.discord?.id ?? null))
}

export async function updateCommandRules(guildId: string, value: unknown): Promise<ActionResult> {
  return change(guildId, 'staffAdmin', (guild) => saveCommandRules(guild, value))
}

async function memberOf(guild: Guild, discordId: string | undefined): Promise<GuildMember | null> {
  return discordId ? guild.members.fetch(discordId).catch(() => null) : null
}

/** Admins and the team may do everything. Staff need the staff permission. */
async function staffMay(guild: Guild, staff: boolean | undefined, discordId: string | undefined, permission: StaffPermission): Promise<GuildMember | null> {
  const member = await memberOf(guild, discordId)
  if (!staff) return member
  if (!member || !(await staffCheck(member, permission))) throw new SettingError("You don't have the staff permission for this.")
  return member
}

/** Staff without "see every case" only find the cases they made. */
async function onlyBy(guild: Guild, access: Looker['access'], discordId: string | undefined): Promise<string | null> {
  if (access !== 'staff') return null
  const member = await memberOf(guild, discordId)
  if (!member) throw new SettingError('Connect the Discord account you use in this server to see cases.')
  return (await staffCheck(member, 'viewCases')) ? null : member.id
}

export async function findCases(guildId: string, query: CaseQuery): Promise<LookResult<{ cases: CaseView[]; total: number; limited: boolean }>> {
  return look(guildId, async ({ guild, viewer, access }) => {
    const q = query && typeof query === 'object' ? query : {}
    const str = (v: unknown) => (typeof v === 'string' ? v.slice(0, 100) : undefined)
    const by = await onlyBy(guild, access, viewer.discord?.id)
    const found = await searchCases(guild.id, { user: str(q.user), moderator: str(q.moderator), type: str(q.type), status: str(q.status), from: str(q.from), to: str(q.to), text: str(q.text), page: Number(q.page) || 0, onlyBy: by })
    return { ...found, limited: by !== null }
  })
}

export async function exportCases(guildId: string): Promise<LookResult<string>> {
  return look(guildId, async ({ guild, viewer, access }) => casesCsv(guild.id, await onlyBy(guild, access, viewer.discord?.id)))
}

export async function pardonCase(guildId: string, number: number, reason: string): Promise<ActionResult> {
  return change(guildId, 'staff', async (guild, viewer, editor) => {
    const me = await staffMay(guild, editor.staff, viewer.discord?.id, 'pardon')
    await pardon(guild, Number(number), me, typeof reason === 'string' ? reason : '')
  })
}

export async function setCaseDuration(guildId: string, number: number, seconds: number): Promise<ActionResult> {
  return change(guildId, 'staff', async (guild, viewer, editor) => {
    await staffMay(guild, editor.staff, viewer.discord?.id, 'extend')
    if (!Number.isInteger(seconds) || seconds < 60) throw new SettingError('Give a length of at least a minute.')
    await changeDuration(guild, Number(number), seconds)
  })
}

export async function setCaseReason(guildId: string, number: number, reason: string): Promise<ActionResult> {
  return change(guildId, 'staff', async (guild, viewer, editor) => {
    await staffMay(guild, editor.staff, viewer.discord?.id, 'editReason')
    if (typeof reason !== 'string' || !reason.trim()) throw new SettingError('Write a reason.')
    await editReason(guild, Number(number), reason)
  })
}

export async function removeCase(guildId: string, number: number): Promise<ActionResult> {
  return change(guildId, 'admin', (guild) => deleteCase(guild, Number(number)))
}
