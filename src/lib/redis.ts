import { Redis } from 'ioredis'

const globalForRedis = globalThis as unknown as { redis?: Redis }

function createRedis(): Redis {
  const client = new Redis(process.env.REDIS_URL ?? 'redis://localhost:6379', {
    lazyConnect: true,
    // The cache is optional: fail fast so callers can go to the source instead.
    maxRetriesPerRequest: 1,
    connectTimeout: 1000,
    commandTimeout: 500,
  })
  let down = false
  client.on('error', (err) => {
    if (!down) console.warn('Redis unavailable, running without a cache:', err.message)
    down = true
  })
  client.on('ready', () => { down = false })
  return client
}

export const redis = (globalForRedis.redis ??= createRedis())

/** Read a cached value. Undefined when it isn't cached (or Redis is down). */
export async function cacheGet<T>(key: string): Promise<T | undefined> {
  const raw = await redis.get(key).catch(() => null)
  return raw === null ? undefined : (JSON.parse(raw) as T)
}

export async function cacheSet(key: string, value: unknown, ttlSeconds: number): Promise<void> {
  await redis.set(key, JSON.stringify(value), 'EX', ttlSeconds).catch(() => null)
}

export async function cacheDelete(...keys: string[]): Promise<void> {
  if (keys.length) await redis.del(...keys).catch(() => null)
}

/** Return the cached value, or load and cache it. Errors are not cached. */
export async function cached<T>(key: string, ttlSeconds: number, load: () => Promise<T>): Promise<T> {
  const hit = await cacheGet<T>(key)
  if (hit !== undefined) return hit
  const value = await load()
  await cacheSet(key, value, ttlSeconds)
  return value
}
