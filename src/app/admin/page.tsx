import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { recentLogs } from '@/bot/utils/logs'
import { botStats, findUsers, listAllServers } from '@/lib/admin'
import { AdminLevel } from '@/lib/admin-levels'
import { getDiscordClient, isDiscordReady } from '@/lib/bot'
import { prisma } from '@/lib/prisma'
import { requireViewer } from '@/lib/viewer'
import { Shell } from '../shell'
import AdminPanel, { type AdminData } from './admin-panel'
import { ADMIN_TABS, isAdminTab } from './sections'
import { NOINDEX } from '@/lib/seo'

export const metadata: Metadata = { title: 'Admin panel', robots: NOINDEX }

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const viewer = await requireViewer('/admin')
  const level = viewer.permissionLevel
  // The page doesn't exist for anyone else.
  if (level < AdminLevel.Premium) notFound()

  const { tab: wanted, q, page } = await searchParams
  const tab = isAdminTab(wanted) && level >= ADMIN_TABS[wanted] ? wanted : 'overview'
  const query = typeof q === 'string' ? q : ''
  const client = isDiscordReady() ? getDiscordClient() : null

  // Only what the open tab needs, so nobody is sent something their level can't see.
  const data: AdminData = {}
  if (tab === 'overview' && client) data.stats = await botStats(client)
  if (tab === 'users') data.users = await findUsers(client, query, Number(page) || 1)
  if (tab === 'servers' && client) data.servers = listAllServers(client)
  if (tab === 'changelog') {
    const entries = await prisma.changelogEntry.findMany({ orderBy: { id: 'desc' }, take: 10 })
    data.changelog = entries.map((e) => ({ id: e.id, version: e.version, body: e.body }))
  }
  if (tab === 'logs') data.logs = recentLogs()

  return (
    <Shell>
      <AdminPanel key={`${tab} ${query}`} tab={tab} level={level} query={query} page={Math.max(1, Number(page) || 1)} botOnline={!!client} data={data} />
    </Shell>
  )
}
