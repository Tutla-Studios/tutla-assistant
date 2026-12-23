'use server'

/** What the tickets tab of the dashboard can do. The checks are in the functions these call. */
import { type ActionResult, change } from '@/website/dashboard/change'
import { deleteTicketPanel, saveTicketPanel } from './tickets'

export async function updateTicketPanel(guildId: string, id: number | null, panel: unknown): Promise<ActionResult> {
  return change(guildId, 'team', (guild) => saveTicketPanel(guild, id, panel))
}

export async function removeTicketPanel(guildId: string, id: number): Promise<ActionResult> {
  return change(guildId, 'team', (guild) => deleteTicketPanel(guild, id))
}
