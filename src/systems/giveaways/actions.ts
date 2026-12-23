'use server'

/** What the giveaways tab of the dashboard can do. The checks are in the functions these call. */
import { type ActionResult, change } from '@/website/dashboard/change'
import { deleteGiveaway, endGiveaway, rerollGiveaway, startGiveaway } from './giveaways'

export async function newGiveaway(guildId: string, giveaway: unknown): Promise<ActionResult> {
  return change(guildId, 'team', async (guild, viewer) => void (await startGiveaway(guild, giveaway, { id: viewer.discord?.id ?? null, name: viewer.name })))
}

export async function finishGiveaway(guildId: string, id: number): Promise<ActionResult> {
  return change(guildId, 'team', (guild) => endGiveaway(guild, id))
}

export async function redrawGiveaway(guildId: string, id: number): Promise<ActionResult> {
  return change(guildId, 'team', (guild) => rerollGiveaway(guild, id))
}

export async function removeGiveaway(guildId: string, id: number): Promise<ActionResult> {
  return change(guildId, 'team', (guild) => deleteGiveaway(guild, id))
}
