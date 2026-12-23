'use server'

/** What the starboards tab of the dashboard can do. The checks are in the functions these call. */
import { type ActionResult, change } from '@/website/dashboard/change'
import { deleteStarboard, saveStarboard } from './save'

/** `id` null makes a new one. */
export async function updateStarboard(guildId: string, id: number | null, starboard: unknown): Promise<ActionResult> {
  return change(guildId, 'team', (guild) => saveStarboard(guild, id, starboard))
}

export async function removeStarboard(guildId: string, id: number): Promise<ActionResult> {
  return change(guildId, 'team', (guild) => deleteStarboard(guild, id))
}
