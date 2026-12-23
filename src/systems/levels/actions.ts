'use server'

/** What the levels tab of the dashboard can do. The checks are in the functions these call. */
import { type ActionResult, change } from '@/website/dashboard/change'
import { changeXp, resetLevels, saveLevels } from './levels'

export async function updateLevels(guildId: string, config: unknown): Promise<ActionResult> {
  return change(guildId, 'team', (guild) => saveLevels(guild, config))
}

export async function setMemberXp(guildId: string, userId: string, xp: number): Promise<ActionResult> {
  return change(guildId, 'team', (guild) => changeXp(guild, userId, 'set', xp))
}

/** Take away the XP of everyone. */
export async function clearLevels(guildId: string): Promise<ActionResult> {
  return change(guildId, 'admin', (guild) => resetLevels(guild))
}
