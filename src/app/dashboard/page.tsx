import type { Metadata } from 'next'
import { prisma } from '@/lib/database/prisma'
import { requireViewer } from '@/lib/account/viewer'
import { listServers } from '@/lib/discord/servers'
import { AdminLevel } from '@/lib/account/admin-levels'
import { hasPremium } from '@/lib/account/premium'
import { accountUrl } from '@/lib/site/urls'
import { Shell } from '@/website/shared/shell'
import ServerList from '@/website/dashboard/server-list'
import { NOINDEX } from '@/lib/site/seo'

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
