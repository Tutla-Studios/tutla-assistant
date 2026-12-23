'use server'

/** What the forms tab of the dashboard can do. The checks are in the functions these call. */
import { type ActionResult, change } from '@/website/dashboard/change'
import { decide, deleteForm, saveForm } from './forms'

export async function updateForm(guildId: string, id: number | null, form: unknown): Promise<ActionResult> {
  return change(guildId, 'team', (guild, _, editor) => saveForm(guild, id, form, editor))
}

export async function removeForm(guildId: string, id: number): Promise<ActionResult> {
  return change(guildId, 'team', (guild) => deleteForm(guild, id))
}

/** Accept or reject an application. Everyone who can open the dashboard of the server may. */
export async function decideSubmission(guildId: string, id: number, accept: boolean, reason: string): Promise<ActionResult> {
  return change(guildId, 'team', async (guild, viewer) => {
    const problems = await decide(guild, id, accept === true, reason, { id: viewer.discord?.id ?? null, name: viewer.name })
    return problems.length ? { note: problems.join(' ') } : undefined
  })
}
