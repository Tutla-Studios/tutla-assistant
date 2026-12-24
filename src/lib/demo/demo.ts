/** Whether the website runs as a demo, without the bot (`npm run dev:demo`). Never in production. */
import type { UserGuild } from '@/lib/account/account'
import { DEMO_ACCOUNTS, DEMO_COOKIE, GUILD_ID, type DemoAs } from './data'

export const isDemo = () => process.env.TUTLA_DEMO === '1' && process.env.NODE_ENV !== 'production'

/** The demo account the visitor chose at /demo. The owner when they chose none. */
export async function demoAccountId(): Promise<string> {
  const { cookies } = await import('next/headers')
  const as = (await cookies()).get(DEMO_COOKIE)?.value
  return DEMO_ACCOUNTS[as && as in DEMO_ACCOUNTS ? (as as DemoAs) : 'owner'].id
}

/** The servers a demo account is in: only the made-up one, with the permissions its roles give. */
export function demoGuilds(accountId: string): UserGuild[] {
  const as = Object.values(DEMO_ACCOUNTS).find((a) => a.id === accountId)
  if (!as) return []
  return [{ id: GUILD_ID, name: 'Cozy Corner', icon: null, banner: null, owner: as === DEMO_ACCOUNTS.owner, permissions: as === DEMO_ACCOUNTS.owner ? '8' : '0', memberCount: 1284, onlineCount: 312 }]
}
