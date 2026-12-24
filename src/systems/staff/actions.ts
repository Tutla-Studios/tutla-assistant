'use server'

/** What the staff tabs of the dashboard can do. The checks are in change() and look(), and in the functions these call. */
import type { Guild, GuildMember } from 'discord.js'
import { prisma } from '@/lib/database/prisma'
import { SettingError } from '@/systems/settings/builder'
import { line, object } from '@/systems/shared/input'
import { type ActionResult, change, look, type LookResult } from '@/website/dashboard/change'
import { completeTask, endLoa } from './automation'
import { staffEvent } from './events'
import { decideSuggestion } from './ladder'
import { staffCsv, staffProfile } from './overview'
import { applyLadderTemplate, saveStaffAccess, saveStaffRoles, saveStaffSettings } from './settings'
import { managesServer, staffCheck, staffSetup } from './staff'
import type { StaffProfile } from './types'

/** The viewer as a member of the server. Staff actions on Discord need one. */
async function memberOf(guild: Guild, discordId: string | undefined): Promise<GuildMember> {
  const member = discordId ? await guild.members.fetch(discordId).catch(() => null) : null
  if (!member) throw new SettingError('Connect the Discord account you use in this server to do this.')
  return member
}

export async function updateStaffSettings(guildId: string, value: unknown): Promise<ActionResult> {
  return change(guildId, 'staffAdmin', (guild, viewer) => saveStaffSettings(guild, value, viewer.discord?.id ?? null))
}

export async function updateStaffRoles(guildId: string, value: unknown): Promise<ActionResult> {
  return change(guildId, 'staffAdmin', (guild, viewer) => saveStaffRoles(guild, value, viewer.discord?.id ?? null))
}

export async function updateStaffAccess(guildId: string, value: unknown): Promise<ActionResult> {
  return change(guildId, 'staffAdmin', (guild, viewer) => saveStaffAccess(guild, value, viewer.discord?.id === guild.ownerId))
}

export async function makeLadder(guildId: string, template: string): Promise<ActionResult> {
  return change(guildId, 'staffAdmin', (guild, viewer) => applyLadderTemplate(guild, template, viewer.discord?.id ?? null))
}

/** A staff member's profile. Staff see their own, and others' only when the server allows it. */
export async function loadStaffProfile(guildId: string, userId: string): Promise<LookResult<StaffProfile | null>> {
  return look(guildId, async ({ guild, viewer, access }) => {
    if (typeof userId !== 'string') throw new SettingError('Unknown member.')
    if (access === 'staff' && viewer.discord?.id !== userId) {
      const { settings } = await staffSetup(guild.id)
      const me = await memberOf(guild, viewer.discord?.id)
      if (!settings.visibility.otherProfiles && !(await staffCheck(me, 'viewStaff'))) throw new SettingError('You can only see your own profile.')
    }
    const profile = await staffProfile(guild, userId)
    // Notes from admins are for admins.
    if (profile && access === 'staff') profile.adminNotes = null
    return profile
  })
}

export async function answerSuggestion(guildId: string, id: number, approve: boolean, roleId: string | null): Promise<ActionResult> {
  return change(guildId, 'staff', async (guild, viewer) => {
    const me = await memberOf(guild, viewer.discord?.id)
    if (!(await staffCheck(me, 'approvePromotions'))) throw new SettingError('You need the staff permission to approve promotions.')
    const answer = await decideSuggestion(guild, Number(id), approve === true, typeof roleId === 'string' ? roleId : null, me)
    if (answer !== 'Done.' && answer !== 'Denied.') throw new SettingError(answer)
  })
}

export async function saveAdminNotes(guildId: string, userId: string, notes: string): Promise<ActionResult> {
  return change(guildId, 'admin', async (guild, viewer) => {
    const text = typeof notes === 'string' ? notes.slice(0, 4000) : ''
    await prisma.staffMember.upsert({ where: { guildId_userId: { guildId: guild.id, userId: String(userId) } }, update: { adminNotes: text }, create: { guildId: guild.id, userId: String(userId), adminNotes: text } })
    await staffEvent(guild, { userId: String(userId), actorId: viewer.discord?.id ?? null, kind: 'note' })
  })
}

export async function endLeave(guildId: string, userId: string): Promise<ActionResult> {
  return change(guildId, 'team', (guild, viewer) => endLoa(guild, String(userId), viewer.discord?.id ?? null))
}

const MAX_TASKS = 100

/** `id` null makes a new task. */
export async function saveTask(guildId: string, id: number | null, value: unknown): Promise<ActionResult> {
  return change(guildId, 'team', async (guild, viewer) => {
    const input = object(value)
    const userId = typeof input.userId === 'string' && input.userId ? input.userId : null
    const roleId = typeof input.roleId === 'string' && input.roleId && guild.roles.cache.has(input.roleId) ? input.roleId : null
    const due = typeof input.dueAt === 'string' && input.dueAt ? new Date(input.dueAt) : null
    if (due && Number.isNaN(due.getTime())) throw new SettingError('That date can\'t be read.')
    const data = { title: line(input.title, 1, 100, 'The title'), description: line(input.description ?? '', 0, 1000, 'The description'), userId, roleId, dueAt: due }
    if (id === null) {
      if ((await prisma.staffTask.count({ where: { guildId: guild.id } })) >= MAX_TASKS) throw new SettingError(`A server can have at most ${MAX_TASKS} tasks.`)
      await prisma.staffTask.create({ data: { guildId: guild.id, createdBy: viewer.discord?.id ?? null, ...data } })
    } else {
      const { count } = await prisma.staffTask.updateMany({ where: { id: Number(id), guildId: guild.id }, data })
      if (!count) throw new SettingError('That task no longer exists.')
    }
  })
}

export async function deleteTask(guildId: string, id: number): Promise<ActionResult> {
  return change(guildId, 'team', (guild) => prisma.staffTask.deleteMany({ where: { id: Number(id), guildId: guild.id } }))
}

/** Mark a task as done: staff for themselves, admins for anyone. */
export async function markTaskDone(guildId: string, id: number, userId: string): Promise<ActionResult> {
  return change(guildId, 'staff', async (guild, viewer, editor) => {
    if (!editor.admin && viewer.discord?.id !== userId) throw new SettingError('You can only mark your own tasks.')
    const who = await memberOf(guild, String(userId))
    return { note: await completeTask(guild, Number(id), who, viewer.discord?.id ?? null) }
  })
}

/** Everyone's stats as a CSV file, for admins and staff who may see other staff. */
export async function exportStaff(guildId: string): Promise<LookResult<string>> {
  return look(guildId, async ({ guild, viewer, access }) => {
    if (access === 'staff') {
      const me = await memberOf(guild, viewer.discord?.id)
      if (!managesServer(me) && !(await staffCheck(me, 'viewStaff'))) throw new SettingError("You can't see other staff's stats.")
    }
    return staffCsv(guild)
  })
}

/** Clear all stats, for a fresh start. */
export async function resetStaffStats(guildId: string, confirm: string): Promise<ActionResult> {
  return change(guildId, 'staffAdmin', async (guild, viewer) => {
    if (confirm !== 'reset') throw new SettingError('Type "reset" to clear all staff stats.')
    await prisma.staffStat.deleteMany({ where: { guildId: guild.id } })
    await staffEvent(guild, { actorId: viewer.discord?.id ?? null, kind: 'settings', text: 'Cleared all staff stats' })
    return { note: 'All staff stats were cleared.' }
  })
}

