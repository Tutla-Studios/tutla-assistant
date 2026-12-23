'use server'

import { revalidatePath } from 'next/cache'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { guildsForUser } from '@/lib/account/account'
import { auth } from '@/lib/account/auth'
import { requireViewer } from '@/lib/account/viewer'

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
