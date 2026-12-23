'use server'

/** What the automessages tab of the dashboard can do. The checks are in the functions these call. */
import { type ActionResult, change } from '@/website/dashboard/change'
import { deleteAutoMessage, saveAutoMessage } from './automessages'

export async function updateAutoMessage(guildId: string, id: number | null, message: unknown): Promise<ActionResult> {
  return change(guildId, 'team', (guild) => saveAutoMessage(guild, id, message))
}

export async function removeAutoMessage(guildId: string, id: number): Promise<ActionResult> {
  return change(guildId, 'team', (guild) => deleteAutoMessage(guild, id))
}
