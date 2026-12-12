import type { Metadata } from 'next'
import { prisma } from '@/lib/prisma'
import { requireViewer } from '@/lib/viewer'
import { listServers } from '@/lib/servers'
import { accountUrl } from '@/lib/urls'
import { Shell } from '../shell'
import ServerList from './server-list'

export const metadata: Metadata = { title: 'Dashboard · Tutla Assistant' }

export default async function Page() {
  const viewer = await requireViewer('/dashboard')
  const [list, profile] = await Promise.all([
    listServers(viewer),
    viewer.discord
      ? prisma.discordUser.findUnique({ where: { id: viewer.discord.id }, select: { coins: true, xp: true, premium: true } })
      : null,
  ])
  return (
    <Shell>
      <ServerList
        viewer={{ name: viewer.name, username: viewer.username, avatarUrl: viewer.avatarUrl, discord: viewer.discord }}
        profile={profile}
        premium={viewer.premiumTier > 0 || !!profile?.premium}
        list={list}
        clientId={process.env.DISCORD_CLIENT_ID ?? ''}
        accountUrl={accountUrl()}
      />
    </Shell>
  )
}
