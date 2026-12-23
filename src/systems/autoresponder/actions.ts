'use server'

/** What the autoresponder tab of the dashboard can do. The checks are in the functions these call. */
import { type ActionResult, change } from '@/website/dashboard/change'
import { deleteAutoResponse, saveAutoResponse } from './save'

/** `id` null makes a new one. */
export async function updateAutoResponse(guildId: string, id: number | null, response: unknown): Promise<ActionResult> {
  return change(guildId, 'team', (guild) => saveAutoResponse(guild, id, response))
}

export async function removeAutoResponse(guildId: string, id: number): Promise<ActionResult> {
  return change(guildId, 'team', (guild) => deleteAutoResponse(guild, id))
}
