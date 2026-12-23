import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { recentLogs } from '@/bot/log-capture'
import { botStats, findUsers, listAllServers } from '@/lib/account/admin'
import { AdminLevel } from '@/lib/account/admin-levels'
import { getDiscordClient, isDiscordReady } from '@/lib/discord/bot'
import { prisma } from '@/lib/database/prisma'
import { requireViewer } from '@/lib/account/viewer'
import { Shell } from '@/website/shared/shell'
import AdminPanel, { type AdminData } from '@/website/admin/admin-panel'
import { ADMIN_TABS, isAdminTab } from '@/website/admin/sections'
import { NOINDEX } from '@/lib/site/seo'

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
