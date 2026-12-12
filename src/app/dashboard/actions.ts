'use server'

import { headers } from 'next/headers'
import { redirect, unstable_rethrow } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { auth } from '@/lib/auth'
import { AccountUnavailableError, guildsForUser } from '@/lib/account'
import { requireViewer } from '@/lib/viewer'
import { addTeamMember, botGuild, removeTeamMember, resetSetting, saveSetting, serverAccess } from '@/lib/servers'
import { SettingError } from '@/bot/settings/builder'

export type ActionResult = { ok: true } | { ok: false; error: string }

/**
 * Run a change to a server, after checking that the signed-in user may make it. Server actions can be
 * called by anyone with any arguments, so nothing from the page is trusted here.
 */
async function change(
  guildId: unknown,
  need: 'team' | 'admin',
  run: (guild: NonNullable<ReturnType<typeof botGuild>>) => Promise<unknown>,
): Promise<ActionResult> {
  try {
    if (typeof guildId !== 'string' || !/^\d{15,21}$/.test(guildId)) throw new SettingError('Unknown server.')
    const viewer = await requireViewer(`/dashboard/${guildId}`)
    const guild = botGuild(guildId)
    const access = guild && (await serverAccess(guild, viewer))
    if (!guild || !access) throw new SettingError("You can't change this server.")
    if (need === 'admin' && access !== 'admin') throw new SettingError('Only admins of the Discord server can change its team.')
    await run(guild)
  } catch (err) {
    unstable_rethrow(err) // redirects
    if (err instanceof SettingError || err instanceof AccountUnavailableError) return { ok: false, error: err.message }
    console.error('Dashboard action failed:', err)
    return { ok: false, error: 'Something went wrong. Please try again.' }
  }
  revalidatePath(`/dashboard/${guildId}`)
  return { ok: true }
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
