'use server'

import { unstable_rethrow } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { SettingError } from '@/systems/settings/builder'
import { editUser, isEditable, publishChangelog, restart } from '@/lib/account/admin'
import { AdminLevel, EDITABLE } from '@/lib/account/admin-levels'
import { AccountUnavailableError, type LinkedAccount } from '@/lib/account/account'
import { requireViewer } from '@/lib/account/viewer'
import type { ActionResult } from '@/website/dashboard/change'

/** Run something for staff. Asks the account site for their level every time, so a level that was taken away stops working at once. */
async function staff(level: AdminLevel, run: (viewer: LinkedAccount) => unknown): Promise<ActionResult> {
  try {
    const viewer = await requireViewer('/admin', true)
    if (viewer.permissionLevel < level) throw new SettingError(`This needs permission level ${level}.`)
    await run(viewer)
  } catch (err) {
    unstable_rethrow(err) // redirects
    if (err instanceof SettingError || err instanceof AccountUnavailableError) return { ok: false, error: err.message }
    console.error('Admin action failed:', err)
    return { ok: false, error: 'Something went wrong. Please try again.' }
  }
  revalidatePath('/admin')
  return { ok: true }
}

export async function changeUser(userId: string, field: string, value: string | boolean): Promise<ActionResult> {
  if (!isEditable(field)) return { ok: false, error: "That can't be changed." }
  return staff(EDITABLE[field], (viewer) => editUser(String(userId), field, value, `@${viewer.username}`))
}

export async function publish(version: string, body: string): Promise<ActionResult> {
  return staff(AdminLevel.Owner, (viewer) => publishChangelog(version, body, `@${viewer.username}`))
}

export async function restartBot(): Promise<ActionResult> {
  return staff(AdminLevel.Root, (viewer) => restart(`@${viewer.username}`))
}
