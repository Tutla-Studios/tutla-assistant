import type { Metadata } from 'next'
import { prisma } from '@/lib/prisma'
import { requireViewer } from '@/lib/viewer'
import { listServers } from '@/lib/servers'
import { AdminLevel } from '@/lib/admin-levels'
import { hasPremium } from '@/lib/premium'
import { accountUrl } from '@/lib/urls'
import { Shell } from '../shell'
import ServerList from './server-list'
import { NOINDEX } from '@/lib/seo'

export const metadata: Metadata = { title: 'Dashboard', robots: NOINDEX }

export default async function Page() {
  const viewer = await requireViewer('/dashboard')
  const [list, premium, profile] = await Promise.all([
    listServers(viewer),
    hasPremium(viewer),
    viewer.discord
      ? prisma.discordUser.findUnique({ where: { id: viewer.discord.id }, select: { coins: true, xp: true } })
      : null,
  ])
  return (
    <Shell>
      <ServerList
        viewer={{ name: viewer.name, username: viewer.username, avatarUrl: viewer.avatarUrl, discord: viewer.discord }}
        profile={profile}
        premium={premium}
        staff={viewer.permissionLevel >= AdminLevel.Premium}
        list={list}
        clientId={process.env.DISCORD_CLIENT_ID ?? ''}
        accountUrl={accountUrl()}
      />
    </Shell>
  )
}
