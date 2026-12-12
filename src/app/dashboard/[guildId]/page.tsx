import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { PermissionFlagsBits } from 'discord.js'
import { requireViewer } from '@/lib/viewer'
import { botGuild, getSettings, listTeam, serverAccess } from '@/lib/servers'
import { serverSettings } from '@/bot/settings'
import { Shell } from '../../shell'
import ServerPanel from './server-panel'

export const metadata: Metadata = { title: 'Server settings · Tutla Assistant' }

export default async function Page({ params }: PageProps<'/dashboard/[guildId]'>) {
  const { guildId } = await params
  if (!/^\d{15,21}$/.test(guildId)) notFound()
  const viewer = await requireViewer(`/dashboard/${guildId}`)
  const guild = botGuild(guildId)
  // The same answer whether the server doesn't exist or isn't theirs.
  const access = guild && (await serverAccess(guild, viewer))
  if (!guild || !access) notFound()

  const [values, team] = await Promise.all([getSettings(guildId), listTeam(guildId)])
  return (
    <Shell>
      <ServerPanel
        server={{
          id: guild.id,
          name: guild.name,
          icon: guild.iconURL({ size: 128 }),
          botIsAdmin: !!guild.members.me?.permissions.has(PermissionFlagsBits.Administrator),
        }}
        details={{
          Members: guild.memberCount.toLocaleString('en'),
          Channels: String(guild.channels.cache.filter((c) => !c.isThread()).size),
          Roles: String(Math.max(guild.roles.cache.size - 1, 0)), // without @everyone
          Emojis: String(guild.emojis.cache.size),
          Boosts: String(guild.premiumSubscriptionCount ?? 0),
        }}
        dates={{ created: guild.createdAt.toISOString(), joined: guild.joinedAt.toISOString() }}
        fields={serverSettings.map((s) => s.toField(guild))}
        values={values}
        team={team}
        canEditTeam={access === 'admin'}
        viewerId={viewer.id}
        clientId={process.env.DISCORD_CLIENT_ID ?? ''}
      />
    </Shell>
  )
}
