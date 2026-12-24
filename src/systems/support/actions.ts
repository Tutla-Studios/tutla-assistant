'use server'

/** What the support tab of the dashboard can do. Staff with "manage support messages" may too. */
import { SettingError } from '@/systems/settings/builder'
import { staffCheck } from '@/systems/staff/staff'
import { type ActionResult, change } from '@/website/dashboard/change'
import type { Guild } from 'discord.js'
import { deleteTopic, saveTopic } from './support'

async function mayManage(guild: Guild, staff: boolean | undefined, discordId: string | undefined) {
  if (!staff) return
  const member = discordId ? await guild.members.fetch(discordId).catch(() => null) : null
  if (!member || !(await staffCheck(member, 'manageSupport'))) throw new SettingError("You don't have the staff permission to change support messages.")
}

export async function saveSupportTopic(guildId: string, id: number | null, value: unknown): Promise<ActionResult> {
  return change(guildId, 'staff', async (guild, viewer, editor) => {
    await mayManage(guild, editor.staff, viewer.discord?.id)
    await saveTopic(guild, id === null ? null : Number(id), value)
  })
}

export async function deleteSupportTopic(guildId: string, id: number): Promise<ActionResult> {
  return change(guildId, 'staff', async (guild, viewer, editor) => {
    await mayManage(guild, editor.staff, viewer.discord?.id)
    await deleteTopic(guild, Number(id))
  })
}
