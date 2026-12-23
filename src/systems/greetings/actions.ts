'use server'

/** What the greetings tab of the dashboard can do. The checks are in the functions these call. */
import { type ActionResult, change } from '@/website/dashboard/change'
import { saveGreeting } from './save'

export async function updateGreeting(guildId: string, kind: string, greeting: unknown): Promise<ActionResult> {
  return change(guildId, 'team', (guild) => saveGreeting(guild, kind, greeting))
}
