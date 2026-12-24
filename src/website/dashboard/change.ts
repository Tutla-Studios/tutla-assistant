/** The one way for the dashboard to change a server. Not a 'use server' file: everything exported from one of those can be called from the browser. */
import { revalidatePath } from 'next/cache'
import { unstable_rethrow } from 'next/navigation'
import { AccountUnavailableError, type LinkedAccount } from '@/lib/account/account'
import { hasPremium } from '@/lib/account/premium'
import { requireViewer } from '@/lib/account/viewer'
import { botGuild, serverAccess, serverHasPremium, staffSettingsLocked } from '@/lib/discord/servers'
import { SettingError } from '@/systems/settings/builder'
import type { Editor } from '@/systems/shared/input'

export type ActionResult = { ok: true; url?: string; note?: string } | { ok: false; error: string }

/**
 * Run a change to a server, after checking that the signed-in user may make it. Server actions can be
 * called by anyone with any arguments, so nothing from the page is trusted here. That is also why they take `unknown`.
 */
export async function change(
  guildId: unknown,
  /**
   * `staff`: anyone with access, staff members too. `team`: the team and administrators. `admin`: only
   * administrators. `staffAdmin`: administrators, or only the owner when they keep the staff settings to themselves.
   */
  need: 'staff' | 'team' | 'admin' | 'staffAdmin',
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
    if (need === 'team' && access === 'staff') throw new SettingError('Staff members can only see the staff pages.')
    if ((need === 'admin' || need === 'staffAdmin') && access !== 'admin') throw new SettingError('Only people who can manage the Discord server can do this.')
    if (need === 'staffAdmin' && (await staffSettingsLocked(guild, viewer))) throw new SettingError('Only the owner of the server can change the staff settings.')
    const [own, server] = await Promise.all([hasPremium(viewer), serverHasPremium(guild)])
    result = await run(guild, viewer, { premium: own || server.active, admin: access === 'admin', staff: access === 'staff' })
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

export type LookResult<T> = { ok: true; data: T } | { ok: false; error: string }

export interface Looker {
  guild: NonNullable<ReturnType<typeof botGuild>>
  viewer: LinkedAccount
  access: NonNullable<Awaited<ReturnType<typeof serverAccess>>>
}

/** Read something about a server for the dashboard, after checking that the signed-in user may see the server at all. */
export async function look<T>(guildId: unknown, read: (who: Looker) => Promise<T>): Promise<LookResult<T>> {
  try {
    if (typeof guildId !== 'string' || !/^\d{15,21}$/.test(guildId)) throw new SettingError('Unknown server.')
    const viewer = await requireViewer(`/dashboard/${guildId}`)
    const guild = botGuild(guildId)
    const access = guild && (await serverAccess(guild, viewer))
    if (!guild || !access) throw new SettingError("You can't see this server.")
    return { ok: true, data: await read({ guild, viewer, access }) }
  } catch (err) {
    unstable_rethrow(err)
    if (err instanceof SettingError || err instanceof AccountUnavailableError) return { ok: false, error: err.message }
    console.error('Dashboard read failed:', err)
    return { ok: false, error: 'Something went wrong. Please try again.' }
  }
}
