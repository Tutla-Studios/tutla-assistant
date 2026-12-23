'use server'

/** What the roles tab of the dashboard can do. The checks are in the functions these call. */
import { type ActionResult, change } from '@/website/dashboard/change'
import { deleteReactionRole, saveAutoRoles, saveReactionRole } from './roles'

export async function updateAutoRoles(guildId: string, roles: unknown): Promise<ActionResult> {
  return change(guildId, 'team', async (guild) => void (await saveAutoRoles(guild, roles)))
}

export async function updateReactionRole(guildId: string, id: number | null, message: unknown): Promise<ActionResult> {
  return change(guildId, 'team', (guild) => saveReactionRole(guild, id, message))
}

export async function removeReactionRole(guildId: string, id: number): Promise<ActionResult> {
  return change(guildId, 'team', (guild) => deleteReactionRole(guild, id))
}
