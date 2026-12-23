'use server'

/** What the autodelete tab of the dashboard can do. The checks are in the functions these call. */
import { type ActionResult, change } from '@/website/dashboard/change'
import { deleteAutoDelete, saveAutoDelete } from './autodelete'

/** `id` null makes a new one. */
export async function updateAutoDelete(guildId: string, id: number | null, rule: unknown): Promise<ActionResult> {
  return change(guildId, 'team', (guild, _, editor) => saveAutoDelete(guild, id, rule, editor))
}

export async function removeAutoDelete(guildId: string, id: number): Promise<ActionResult> {
  return change(guildId, 'team', (guild) => deleteAutoDelete(guild, id))
}
