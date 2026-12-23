/** The Tutla API, as one of its users. Uses the token from when they signed in to this website. */
import { auth } from './auth'
import { prisma } from '@/lib/database/prisma'
import { accountUrl } from '@/lib/site/urls'

/** They never signed in here, or their sign-in expired. */
export class SignInNeededError extends Error {}

export interface ApiBadge {
  label: string
  icon: string
}

export interface ApiUser {
  id: string
  username: string
  name: string
  avatarUrl: string | null
  premiumTier: number
  createdAt: string
  email: string
  emailVerified: boolean
  bio: string | null
  coins: number
  permissionLevel: number
}

export interface ApiProfile {
  id: string
  username: string
  name: string
  avatarUrl: string | null
  bio: string | null
  premiumTier: number
  createdAt: string
  badges: ApiBadge[]
  connections: { provider: string; username: string | null }[]
}

export interface ApiPurchase {
  item: { name: string } | null
  app: { name: string } | null
  amount: number | null
  coinAmount: number | null
  currency: string | null
  status: string
  createdAt: string
}

export interface ApiSubscription {
  item: { name: string } | null
  app: { name: string } | null
  status: string
  currentPeriodEnd: string | null
}

async function token(accountId: string): Promise<string> {
  const row = await prisma.account.findFirst({ where: { providerId: 'tutla', accountId }, select: { id: true, userId: true } })
  if (!row) throw new SignInNeededError()
  try {
    // Gets a new one when it has run out.
    const { accessToken } = await auth.api.getAccessToken({ body: { accountId: row.id, userId: row.userId } })
    if (accessToken) return accessToken
  } catch (err) {
    console.warn('Getting a Tutla access token failed:', err instanceof Error ? err.message : err)
  }
  throw new SignInNeededError()
}

async function get<T>(accountId: string, path: string): Promise<T> {
  const res = await fetch(`${accountUrl()}${path}`, { headers: { Authorization: `Bearer ${await token(accountId)}` }, cache: 'no-store', signal: AbortSignal.timeout(8000) })
  if (res.status === 401) throw new SignInNeededError()
  if (!res.ok) throw new Error(`Tutla API: HTTP ${res.status} for ${path}`)
  return res.json()
}

export const tutlaUser = (accountId: string) => get<ApiUser>(accountId, '/api/oauth/userinfo')
export const tutlaFriends = (accountId: string) => get<{ friends: Pick<ApiUser, 'id' | 'name' | 'username' | 'premiumTier'>[]; total: number }>(accountId, '/api/friends')
export const tutlaPurchases = (accountId: string) =>
  get<{ purchases: ApiPurchase[]; subscriptions: ApiSubscription[]; meta: { totalPurchases: number } }>(accountId, '/api/purchases')

/** Anyone's public profile, or null. */
export async function tutlaProfile(username: string): Promise<ApiProfile | null> {
  const res = await fetch(`${accountUrl()}/api/users/${encodeURIComponent(username)}`, { cache: 'no-store', signal: AbortSignal.timeout(8000) })
  if (res.status === 404) return null
  if (!res.ok) throw new Error(`Tutla API: HTTP ${res.status} for a profile`)
  return res.json()
}
