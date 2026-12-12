'use server'

import { headers } from 'next/headers'
import { redirect, unstable_rethrow } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { auth } from '@/lib/auth'
import { AccountUnavailableError, guildsForUser, type LinkedAccount } from '@/lib/account'
import { requireViewer } from '@/lib/viewer'
import { addTeamMember, botGuild, removeTeamMember, resetSetting, saveSetting, serverAccess } from '@/lib/servers'
import { SettingError } from '@/bot/settings/builder'
import { userValues } from '@/bot/server/messages'
import { saveAutoBan } from '@/bot/server/autoban'
import { deleteAutoDelete, saveAutoDelete } from '@/bot/server/autodelete'
import { deleteAutoMessage, saveAutoMessage } from '@/bot/server/automessages'
import { decide, deleteForm, saveForm } from '@/bot/server/forms'
import { deleteGiveaway, endGiveaway, rerollGiveaway, startGiveaway } from '@/bot/server/giveaways'
import type { Editor } from '@/bot/server/input'
import { changeXp, resetLevels, saveLevels } from '@/bot/server/levels'
import { deleteReactionRole, saveAutoRoles, saveReactionRole } from '@/bot/server/roles'
import { deleteTicketPanel, saveTicketPanel } from '@/bot/server/tickets'
import { hasPremium } from '@/lib/premium'
import { deleteAutoResponse, deleteEmbed, deleteStarboard, saveAutoResponse, saveEmbed, saveGreeting, saveLogging, saveStarboard, sendEmbed } from '@/bot/server/store'

export type ActionResult = { ok: true; url?: string; note?: string } | { ok: false; error: string }

/**
 * Run a change to a server, after checking that the signed-in user may make it. Server actions can be
 * called by anyone with any arguments, so nothing from the page is trusted here.
 */
async function change(
  guildId: unknown,
  need: 'team' | 'admin',
  /** May return a link, or `{ note }`, to show with the result. */
  run: (guild: NonNullable<ReturnType<typeof botGuild>>, viewer: LinkedAccount, editor: Editor) => Promise<unknown>,
): Promise<ActionResult> {
  let result: unknown
  try {
    if (typeof guildId !== 'string' || !/^\d{15,21}$/.test(guildId)) throw new SettingError('Unknown server.')
    const viewer = await requireViewer(`/dashboard/${guildId}`)
    const guild = botGuild(guildId)
    const access = guild && (await serverAccess(guild, viewer))
    if (!guild || !access) throw new SettingError("You can't change this server.")
    if (need === 'admin' && access !== 'admin') throw new SettingError('Only people who can manage the Discord server can do this.')
    result = await run(guild, viewer, { premium: await hasPremium(viewer), admin: access === 'admin' })
  } catch (err) {
    unstable_rethrow(err) // redirects
    if (err instanceof SettingError || err instanceof AccountUnavailableError) return { ok: false, error: err.message }
    console.error('Dashboard action failed:', err)
    return { ok: false, error: 'Something went wrong. Please try again.' }
  }
  revalidatePath(`/dashboard/${guildId}`)
  const note = result && typeof result === 'object' && 'note' in result ? String(result.note) : undefined
  return { ok: true, ...(typeof result === 'string' ? { url: result } : {}), ...(note ? { note } : {}) }
}

/** `value` null clears the setting. */
export async function updateSetting(guildId: string, key: string, value: string | boolean | null): Promise<ActionResult> {
  return change(guildId, 'team', (guild) =>
    value === null ? resetSetting(guild.id, String(key)) : saveSetting(guild, String(key), value),
  )
}

export async function addMember(guildId: string, username: string): Promise<ActionResult> {
  return change(guildId, 'admin', (guild) => addTeamMember(guild.id, String(username)))
}

export async function removeMember(guildId: string, accountId: string): Promise<ActionResult> {
  return change(guildId, 'admin', (guild) => removeTeamMember(guild.id, String(accountId)))
}

// Everything below is checked by the functions in src/bot/server. `unknown`, because anyone can send anything.

export async function updateLogging(guildId: string, logging: unknown): Promise<ActionResult> {
  return change(guildId, 'team', (guild) => saveLogging(guild, logging))
}

export async function updateGreeting(guildId: string, kind: string, greeting: unknown): Promise<ActionResult> {
  return change(guildId, 'team', (guild) => saveGreeting(guild, kind, greeting))
}

/** `id` null makes a new one. */
export async function updateAutoResponse(guildId: string, id: number | null, response: unknown): Promise<ActionResult> {
  return change(guildId, 'team', (guild) => saveAutoResponse(guild, id, response))
}

export async function removeAutoResponse(guildId: string, id: number): Promise<ActionResult> {
  return change(guildId, 'team', (guild) => deleteAutoResponse(guild, id))
}

/** `id` null makes a new one. */
export async function updateStarboard(guildId: string, id: number | null, starboard: unknown): Promise<ActionResult> {
  return change(guildId, 'team', (guild) => saveStarboard(guild, id, starboard))
}

export async function removeStarboard(guildId: string, id: number): Promise<ActionResult> {
  return change(guildId, 'team', (guild) => deleteStarboard(guild, id))
}

export async function updateEmbed(guildId: string, name: string, message: unknown): Promise<ActionResult> {
  return change(guildId, 'team', (guild) => saveEmbed(guild, name, message))
}

export async function removeEmbed(guildId: string, id: number): Promise<ActionResult> {
  return change(guildId, 'team', (guild) => deleteEmbed(guild, id))
}

export async function postEmbed(guildId: string, channelId: string, message: unknown): Promise<ActionResult> {
  return change(guildId, 'team', async (guild, viewer) => {
    const member = viewer.discord ? await guild.members.fetch(viewer.discord.id).catch(() => null) : null
    return sendEmbed(guild, channelId, message, {
      sender: member ? { ...userValues(member.user, member) } : { 'user.name': viewer.name, 'user.username': viewer.username, 'user.mention': viewer.name },
      // Only people who could ping everyone themselves can do it from here.
      everyone: !!member?.permissions.has('MentionEveryone'),
    })
  })
}

// `id` null makes a new one.

export async function updateAutoDelete(guildId: string, id: number | null, rule: unknown): Promise<ActionResult> {
  return change(guildId, 'team', (guild, _, editor) => saveAutoDelete(guild, id, rule, editor))
}

export async function removeAutoDelete(guildId: string, id: number): Promise<ActionResult> {
  return change(guildId, 'team', (guild) => deleteAutoDelete(guild, id))
}

export async function updateAutoBan(guildId: string, config: unknown): Promise<ActionResult> {
  return change(guildId, 'team', (guild, _, editor) => saveAutoBan(guild, config, editor))
}

export async function updateAutoMessage(guildId: string, id: number | null, message: unknown): Promise<ActionResult> {
  return change(guildId, 'team', (guild) => saveAutoMessage(guild, id, message))
}

export async function removeAutoMessage(guildId: string, id: number): Promise<ActionResult> {
  return change(guildId, 'team', (guild) => deleteAutoMessage(guild, id))
}

export async function updateAutoRoles(guildId: string, roles: unknown): Promise<ActionResult> {
  return change(guildId, 'team', async (guild) => void (await saveAutoRoles(guild, roles)))
}

export async function updateReactionRole(guildId: string, id: number | null, message: unknown): Promise<ActionResult> {
  return change(guildId, 'team', (guild) => saveReactionRole(guild, id, message))
}

export async function removeReactionRole(guildId: string, id: number): Promise<ActionResult> {
  return change(guildId, 'team', (guild) => deleteReactionRole(guild, id))
}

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

export async function updateTicketPanel(guildId: string, id: number | null, panel: unknown): Promise<ActionResult> {
  return change(guildId, 'team', (guild) => saveTicketPanel(guild, id, panel))
}

export async function removeTicketPanel(guildId: string, id: number): Promise<ActionResult> {
  return change(guildId, 'team', (guild) => deleteTicketPanel(guild, id))
}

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

/** Ask Discord for the server list again instead of waiting for the cache to expire. */
export async function refreshServers(): Promise<void> {
  const viewer = await requireViewer('/dashboard', true)
  if (viewer.discord) await guildsForUser(viewer.id, { fresh: true })
  revalidatePath('/dashboard')
}

export async function signOut(): Promise<void> {
  await auth.api.signOut({ headers: await headers() })
  redirect('/')
}
