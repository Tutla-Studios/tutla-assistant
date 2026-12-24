/** The signed-in user of the website. */
import { cache } from 'react'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { auth } from './auth'
import { prisma } from '@/lib/database/prisma'
import { accountForUser, type LinkedAccount } from './account'
import { demoAccountId, isDemo } from '@/lib/demo/demo'

/** Only paths on this site, so ?next= can't send people elsewhere after signing in. */
export function safeNext(next: unknown, fallback = '/dashboard'): string {
  return typeof next === 'string' && /^\/(?![/\\])/.test(next) && !/[\\\s]/.test(next) ? next : fallback
}

/** The Tutla user ID of the current session, or null when signed out. */
export const sessionAccountId = cache(async (): Promise<string | null> => {
  if (isDemo()) return demoAccountId()
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session) return null
  const account = await prisma.account.findFirst({
    where: { userId: session.user.id, providerId: 'tutla' },
    select: { accountId: true },
  })
  return account?.accountId ?? null
})

/**
 * The signed-in Tutla account, or a redirect to the login page. Their account is checked against
 * account.tutla.net (cached): if they disconnected Discord there, they are signed out here.
 */
export const requireViewer = cache(async (next: string, fresh = false): Promise<LinkedAccount> => {
  const id = await sessionAccountId()
  if (!id) redirect(`/login?next=${encodeURIComponent(next)}`)
  const { account, signedOut } = await accountForUser(id, { fresh })
  if (signedOut || !account) redirect('/login?reason=disconnected')
  return account
})
