/**
 * Maps Discord accounts to Tutla accounts. account.tutla.net is the source of truth: results are
 * cached in Redis, and the last known state is kept in Postgres for when it can't be reached.
 */
import { prisma } from '@/lib/database/prisma'
import { cacheDelete, cacheGet, cacheSet } from '@/lib/database/redis'
import { accountUrl } from '@/lib/site/urls'
import { demoGuilds, isDemo } from '@/lib/demo/demo'

const LINKED_TTL = 10 * 60
/** Short, so someone who just connected isn't told otherwise for long. */
const UNLINKED_TTL = 30
const GUILDS_TTL = 5 * 60
/** Slash commands have to answer within 3 seconds, and the lookup runs before them. */
const LOOKUP_TIMEOUT_MS = 1500

export interface LinkedAccount {
  id: string
  username: string
  name: string
  avatarUrl: string | null
  premiumTier: number
  permissionLevel: number
  /** Keys the account holds through the Tutla Shop, such as "assistant_premium". */
  entitlements: string[]
  discord: { id: string; username: string | null; avatarUrl: string | null } | null
}

export interface UserGuild {
  id: string
  name: string
  icon: string | null
  banner: string | null
  owner: boolean
  /** Permission bitfield, as a decimal string. */
  permissions: string
  memberCount: number | null
  onlineCount: number | null
}

interface LookupResult {
  user: Omit<LinkedAccount, 'discord' | 'entitlements'> & { suspended: boolean; entitlements?: string[] }
  discord: (NonNullable<LinkedAccount['discord']> & { guilds?: UserGuild[] | null }) | null
}

type LookupBy = { discordId: string } | { userId: string }

const cacheKey = (by: LookupBy) => ('discordId' in by ? `tutla:discord:${by.discordId}` : `tutla:user:${by.userId}`)
const guildsKey = (accountId: string) => `tutla:guilds:${accountId}`

/** The account site couldn't be asked, and there is nothing stored to fall back on. */
export class AccountUnavailableError extends Error {}

/** Null when there is no such user, or they haven't signed in here. Throws when the API can't be reached. */
async function lookup(by: LookupBy, include?: 'guilds', timeout = LOOKUP_TIMEOUT_MS): Promise<LookupResult | null> {
  const res = await fetch(`${accountUrl()}/api/connections/lookup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      clientId: process.env.TUTLA_CLIENT_ID,
      clientSecret: process.env.TUTLA_CLIENT_SECRET,
      ...by,
      include,
    }),
    cache: 'no-store',
    signal: AbortSignal.timeout(timeout),
  })
  // An HTML 404 means the endpoint itself is missing, not the user.
  if (res.status === 404 && res.headers.get('content-type')?.includes('json')) return null
  if (!res.ok) throw new Error(`Account lookup failed (HTTP ${res.status})`)
  const result = (await res.json()) as LookupResult
  return result.user.suspended ? null : result
}

/** Sign a Tutla account out of this website everywhere. */
async function revokeSessions(accountId: string) {
  await prisma.session.deleteMany({
    where: { user: { accounts: { some: { providerId: 'tutla', accountId } } } },
  })
}

/** Forget the Discord account of a Tutla account, and sign them out. */
async function disconnect(accountId: string, discordId: string | null) {
  await prisma.tutlaAccount.updateMany({
    where: { id: accountId },
    data: { discordId: null, discordUsername: null, discordAvatarUrl: null, syncedAt: new Date() },
  })
  await revokeSessions(accountId)
  await cacheDelete(
    cacheKey({ userId: accountId }),
    guildsKey(accountId),
    ...(discordId ? [cacheKey({ discordId })] : []),
  )
}

/** Store what the account site said. `signedOut` is true when their Discord account was disconnected. */
async function store(by: LookupBy, result: LookupResult | null): Promise<{ account: LinkedAccount | null; signedOut: boolean }> {
  if (!result) {
    const row = await prisma.tutlaAccount.findUnique({
      where: 'discordId' in by ? { discordId: by.discordId } : { id: by.userId },
      select: { id: true, discordId: true },
    })
    if (row) await disconnect(row.id, row.discordId)
    else if ('userId' in by) await revokeSessions(by.userId)
    return { account: null, signedOut: 'userId' in by }
  }

  const { user, discord } = result
  const account: LinkedAccount = {
    id: user.id,
    username: user.username,
    name: user.name,
    avatarUrl: user.avatarUrl,
    premiumTier: user.premiumTier,
    permissionLevel: user.permissionLevel,
    entitlements: Array.isArray(user.entitlements) ? user.entitlements.filter((e) => typeof e === 'string') : [],
    discord: discord && { id: discord.id, username: discord.username, avatarUrl: discord.avatarUrl },
  }

  const previous = await prisma.tutlaAccount.findUnique({ where: { id: user.id }, select: { discordId: true } })
  const signedOut = !!previous?.discordId && !discord
  if (signedOut) await disconnect(user.id, previous.discordId)
  if (previous?.discordId && discord && previous.discordId !== discord.id) {
    await cacheDelete(cacheKey({ discordId: previous.discordId }), guildsKey(user.id))
  }
  if (discord) {
    // The Discord account moved over from another Tutla account.
    const other = await prisma.tutlaAccount.findFirst({ where: { discordId: discord.id, id: { not: user.id } } })
    if (other) await disconnect(other.id, discord.id)
  }

  const data = {
    username: account.username,
    name: account.name,
    avatarUrl: account.avatarUrl,
    premiumTier: account.premiumTier,
    permissionLevel: account.permissionLevel,
    entitlements: account.entitlements,
    discordId: discord?.id ?? null,
    discordUsername: discord?.username ?? null,
    discordAvatarUrl: discord?.avatarUrl ?? null,
    syncedAt: new Date(),
  }
  await prisma.tutlaAccount.upsert({ where: { id: user.id }, update: data, create: { id: user.id, ...data } })
  return { account, signedOut }
}

/** The last state we stored, for when the account site is down. */
async function stored(by: LookupBy): Promise<LinkedAccount> {
  const row = await prisma.tutlaAccount.findUnique({
    where: 'discordId' in by ? { discordId: by.discordId } : { id: by.userId },
  })
  if (!row) throw new AccountUnavailableError('The Tutla account service is unavailable.')
  return {
    id: row.id,
    username: row.username,
    name: row.name,
    avatarUrl: row.avatarUrl,
    premiumTier: row.premiumTier,
    permissionLevel: row.permissionLevel,
    entitlements: row.entitlements,
    discord: row.discordId
      ? { id: row.discordId, username: row.discordUsername, avatarUrl: row.discordAvatarUrl }
      : null,
  }
}

async function find(by: LookupBy, fresh: boolean) {
  // The demo's accounts exist only here.
  if (isDemo()) return { account: await stored(by).catch(() => null), signedOut: false }
  if (!fresh) {
    const hit = await cacheGet<LinkedAccount | null>(cacheKey(by))
    if (hit !== undefined) return { account: hit, signedOut: false }
  }
  let result: LookupResult | null
  try {
    result = await lookup(by)
  } catch (err) {
    console.warn('Tutla account lookup failed, using stored data:', err instanceof Error ? err.message : err)
    return { account: await stored(by), signedOut: false }
  }
  const found = await store(by, result)
  const { account } = found
  const ttl = account?.discord ? LINKED_TTL : UNLINKED_TTL
  await cacheSet(cacheKey(by), account, ttl)
  if (account) await cacheSet(cacheKey({ userId: account.id }), account, ttl)
  if (account?.discord) await cacheSet(cacheKey({ discordId: account.discord.id }), account, ttl)
  return found
}

/**
 * The Tutla account a Discord user has connected, or null. Cached for 10 minutes unless `fresh`.
 * Throws AccountUnavailableError when it can't be known.
 */
export async function accountForDiscord(discordId: string, { fresh = false } = {}): Promise<LinkedAccount | null> {
  return (await find({ discordId }, fresh)).account
}

/** Refresh a Tutla account. `signedOut` means its sessions were just ended. */
export function accountForUser(userId: string, { fresh = false } = {}) {
  return find({ userId }, fresh)
}

/**
 * The servers a Tutla user is in on Discord. Null when Discord can't be asked, usually because they
 * have to reconnect their account.
 */
export async function guildsForUser(userId: string, { fresh = false } = {}): Promise<UserGuild[] | null> {
  if (isDemo()) return demoGuilds(userId)
  const key = guildsKey(userId)
  if (!fresh) {
    const hit = await cacheGet<UserGuild[]>(key)
    if (hit) return hit
  }
  const result = await lookup({ userId }, 'guilds', 10_000).catch((err) => {
    console.warn('Could not list servers:', err instanceof Error ? err.message : err)
    return null
  })
  const guilds = result?.discord?.guilds ?? null
  if (guilds) await cacheSet(key, guilds, GUILDS_TTL)
  return guilds
}

/** Find any Tutla account by username, through its public profile. Null when there is none. */
export async function findTutlaUser(username: string): Promise<{ id: string; username: string; name: string; avatarUrl: string | null; premiumTier: number } | null> {
  const res = await fetch(`${accountUrl()}/api/users/${encodeURIComponent(username)}`, {
    cache: 'no-store',
    signal: AbortSignal.timeout(5000),
  })
  if (res.status === 404) return null
  if (!res.ok) throw new AccountUnavailableError('The Tutla account service is unavailable.')
  return res.json()
}
