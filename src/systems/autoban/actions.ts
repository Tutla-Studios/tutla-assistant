'use server'

/** What the autoban tab of the dashboard can do. The checks are in the functions these call. */
import { type ActionResult, change } from '@/website/dashboard/change'
import { saveAutoBan } from './autoban'

export async function updateAutoBan(guildId: string, config: unknown): Promise<ActionResult> {
  return change(guildId, 'team', (guild, _, editor) => saveAutoBan(guild, config, editor))
}
