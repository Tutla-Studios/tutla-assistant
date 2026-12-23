'use server'

/** What the logging tab of the dashboard can do. The checks are in the functions these call. */
import { type ActionResult, change } from '@/website/dashboard/change'
import { saveLogging } from './save'

export async function updateLogging(guildId: string, logging: unknown): Promise<ActionResult> {
  return change(guildId, 'team', (guild) => saveLogging(guild, logging))
}
