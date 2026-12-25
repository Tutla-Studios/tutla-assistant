import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { ChannelType, PermissionFlagsBits, type Guild } from 'discord.js'
import { requireViewer } from '@/lib/account/viewer'
import { botGuild, getSettings, listTeam, serverAccess, serverHasPremium, staffSettingsLocked } from '@/lib/discord/servers'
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
import { staffSetup, staffStatus } from '@/systems/staff/staff'
import { ladderRoles, listTasks, openSuggestions, staffOverview, staffProfile, tasksFor } from '@/systems/staff/overview'
import type { StaffData } from '@/systems/staff/types'
import { ALL_STAFF_PERMISSIONS } from '@/systems/staff/permissions'
import { STAFF_PERMISSIONS } from '@/systems/staff/permissions'
import { StaffHome } from '@/systems/staff/tab'
import { slotUsage } from '@/lib/account/server-premium'
import { modSetup } from '@/systems/moderation/cases'
import { prisma } from '@/lib/database/prisma'
import { commandRules } from '@/systems/moderation/rules'
import type { ModData } from '@/systems/moderation/types'
import { CasesBrowser, CasesPremiumNote, ReportsPremiumNote, ReportsBrowser } from '@/systems/moderation/tab'
import { serverPrefix, textCommands } from '@/bot/prefix'
import { musicRules } from '@/systems/music/rules'
import { supportTopics } from '@/systems/support/support'
import { MusicBlacklist } from '@/systems/music/tab'
import { SupportTopics } from '@/systems/support/tab'

/** What the moderation tabs need. */
async function modData(guild: Guild): Promise<ModData> {
  const [{ settings }, rules, prefix, openReports] = await Promise.all([modSetup(guild.id), commandRules(guild.id), serverPrefix(guild.id), prisma.modReport.count({ where: { guildId: guild.id, status: 'open' } })])
  return { settings, rules, prefix, commands: textCommands(), openReports }
}

export const metadata: Metadata = { title: 'Server settings', robots: NOINDEX }

/** What the staff tabs need. */
async function staffData(guild: Guild, premium: boolean, viewer: Awaited<ReturnType<typeof requireViewer>>): Promise<StaffData> {
  const [setup, roles, rows, suggestions, tasks, locked] = await Promise.all([
    staffSetup(guild.id), ladderRoles(guild), staffOverview(guild), openSuggestions(guild), listTasks(guild.id), staffSettingsLocked(guild, viewer),
  ])
  return {
    premium,
    settings: setup.settings,
    roles,
    rows,
    suggestions,
    tasks,
    teamPermissions: setup.teamPermissions,
    teamLimited: setup.teamPermissions.length !== ALL_STAFF_PERMISSIONS.length,
    ownerOnly: setup.ownerOnly,
    isOwner: viewer.discord?.id === guild.ownerId,
    locked,
  }
}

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

  if (access === 'staff') {
    // Members with a staff role who don't manage the server only see the staff pages.
    const member = viewer.discord && (await guild.members.fetch(viewer.discord.id).catch(() => null))
    if (!member) notFound()
    const [status, setup, tasks, premium, music, support, prefix] = await Promise.all([
      staffStatus(member), staffSetup(guild.id), listTasks(guild.id), serverHasPremium(guild), musicRules(guild.id), supportTopics(guild.id), serverPrefix(guild.id),
    ])
    const may = (p: Parameters<typeof status.permissions.has>[0]) => status.permissions.has(p)
    const staffTabs = [
      ...(may('warn') || may('viewCases')
        ? [{ id: 'cases', label: may('viewCases') ? 'Cases' : 'My cases', content: premium.active ? <CasesBrowser serverId={guild.id} may={{ note: may('note'), pardon: may('pardon'), extend: may('extend'), editReason: may('editReason'), delete: false }} /> : <CasesPremiumNote premium={false} /> }]
        : []),
      ...(may('reports') ? [{ id: 'reports', label: 'Reports', content: premium.active ? <ReportsBrowser serverId={guild.id} /> : <ReportsPremiumNote premium={false} /> }] : []),
      ...(may('manageSupport') ? [{ id: 'support', label: 'Support messages', content: <SupportTopics serverId={guild.id} topics={support} roles={choices(guild).allRoles} values={{}} prefix={prefix} /> }] : []),
      ...(may('musicBlacklist') ? [{ id: 'music', label: 'Music blacklist', content: <MusicBlacklist serverId={guild.id} blocks={music.blocks} /> }] : []),
    ]
    const { visibility } = setup.settings
    const seesOthers = visibility.leaderboard || status.permissions.has('viewStaff')
    const [profile, rows] = await Promise.all([
      setup.settings.enabled ? staffProfile(guild, member.id) : null,
      setup.settings.enabled && seesOthers ? staffOverview(guild) : null,
    ])
    if (profile) profile.adminNotes = null
    return (
      <Shell>
        {!premium.active && <p style={{ marginBottom: 12 }}>Staff management needs Tutla Premium for this server.</p>}
        <StaffHome
          server={{ id: guild.id, name: guild.name, icon: guild.iconURL({ size: 128 }) }}
          profile={profile}
          roles={choices(guild).allRoles}
          tasks={tasksFor(tasks, member)}
          leaderboard={rows}
          permissions={[...status.permissions].map((p) => STAFF_PERMISSIONS[p])}
          shownMetrics={visibility.metrics}
          tabs={staffTabs}
        />
      </Shell>
    )
  }

  const [values, team, config, embeds, submissions, giveaways, levels, ownPremium, serverPremium, premiumSlots] = await Promise.all([
    getSettings(guildId), listTeam(guildId), getConfig(guildId), listEmbeds(guildId), listSubmissions(guild), listGiveaways(guild), leaderboard(guild, 0, 25), hasPremium(viewer), serverHasPremium(guild), slotUsage(viewer),
  ])
  const [staff, moderation, music, support] = await Promise.all([staffData(guild, serverPremium.active, viewer), modData(guild), musicRules(guild.id), supportTopics(guild.id)])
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
        serverPremium={serverPremium}
        premiumSlots={premiumSlots}
        viewerHasPremium={ownPremium}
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
          // Premium settings unlock with the viewer's own premium, or the server's.
          premium: ownPremium || serverPremium.active,
          admin: access === 'admin',
          viewerDiscordId: viewer.discord?.id ?? null,
          staff,
          moderation,
          music,
          support,
          defaults: { greetings: DEFAULT_GREETING, starboards: DEFAULT_STARBOARD, entry: DEFAULT_ENTRY },
          // Mentions and timestamps only become readable in Discord.
          values: Object.fromEntries(Object.entries(serverValues(guild)).filter(([, v]) => v && !v.startsWith('<'))),
        }}
      />
    </Shell>
  )
}
