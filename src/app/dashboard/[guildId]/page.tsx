import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { ChannelType, PermissionFlagsBits, type Guild } from 'discord.js'
import { requireViewer } from '@/lib/account/viewer'
import { botGuild, getSettings, listTeam, serverAccess } from '@/lib/discord/servers'
import { serverSettings } from '@/systems/settings'
import { getConfig } from '@/systems/shared/config'
import { listSubmissions } from '@/systems/forms/forms'
import { listGiveaways } from '@/systems/giveaways/giveaways'
import { leaderboard } from '@/systems/levels/levels'
import { hasPremium } from '@/lib/account/premium'
import { serverValues } from '@/systems/shared/messages'
import { listEmbeds } from '@/systems/embeds/embeds'
import { DEFAULT_GREETING } from '@/systems/greetings/save'
import { DEFAULT_ENTRY, DEFAULT_STARBOARD } from '@/systems/starboards/save'
import { POSTABLE } from '@/systems/shared/input'
import { Shell } from '@/website/shared/shell'
import ServerPanel from '@/website/dashboard/server-panel'
import { NOINDEX } from '@/lib/site/seo'

export const metadata: Metadata = { title: 'Server settings', robots: NOINDEX }

/** The choices for everything that is set up with a channel, role or emoji. */
function choices(guild: Guild) {
  const me = guild.members.me
  const position = (c: object) => ('rawPosition' in c ? Number(c.rawPosition) : 0)
  const channels = [...guild.channels.cache.values()].filter((c) => !c.isThread()).sort((a, b) => position(a) - position(b))
  const option = (c: (typeof channels)[number]) => ({ value: c.id, label: c.type === ChannelType.GuildCategory ? `${c.name} (category)` : `#${c.name}${c.parent ? ` (${c.parent.name})` : ''}` })
  return {
    channels: channels
      .filter((c) => (POSTABLE as readonly ChannelType[]).includes(c.type) && me && c.permissionsFor(me)?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.EmbedLinks]))
      .map(option),
    allChannels: channels.map(option),
    categories: channels.filter((c) => c.type === ChannelType.GuildCategory).map((c) => ({ value: c.id, label: c.name })),
    // For who may do something, which also works for roles the bot can't give.
    allRoles: [...guild.roles.cache.values()].filter((r) => r.id !== guild.id && !r.managed).sort((a, b) => b.position - a.position).map((r) => ({ value: r.id, label: `@${r.name}` })),
    roles: [...guild.roles.cache.values()]
      .filter((r) => r.id !== guild.id && !r.managed && r.editable)
      .sort((a, b) => b.position - a.position)
      .map((r) => ({ value: r.id, label: `@${r.name}` })),
    emojis: [...guild.emojis.cache.values()].map((e) => ({ value: e.toString(), label: `:${e.name}:` })),
  }
}

export default async function Page({ params, searchParams }: PageProps<'/dashboard/[guildId]'>) {
  const { guildId } = await params
  const { tab } = await searchParams
  if (!/^\d{15,21}$/.test(guildId)) notFound()
  const viewer = await requireViewer(`/dashboard/${guildId}`)
  const guild = botGuild(guildId)
  // The same answer whether the server doesn't exist or isn't theirs.
  const access = guild && (await serverAccess(guild, viewer))
  if (!guild || !access) notFound()

  const [values, team, config, embeds, submissions, giveaways, levels, premium] = await Promise.all([
    getSettings(guildId), listTeam(guildId), getConfig(guildId), listEmbeds(guildId), listSubmissions(guild), listGiveaways(guild), leaderboard(guild, 0, 25), hasPremium(viewer),
  ])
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
        startTab={typeof tab === 'string' ? tab : undefined}
        features={{
          ...choices(guild),
          config,
          embeds,
          submissions,
          giveaways,
          leaderboard: levels,
          premium,
          admin: access === 'admin',
          viewerDiscordId: viewer.discord?.id ?? null,
          defaults: { greetings: DEFAULT_GREETING, starboards: DEFAULT_STARBOARD, entry: DEFAULT_ENTRY },
          // Mentions and timestamps only become readable in Discord.
          values: Object.fromEntries(Object.entries(serverValues(guild)).filter(([, v]) => v && !v.startsWith('<'))),
        }}
      />
    </Shell>
  )
}
