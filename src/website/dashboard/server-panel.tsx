'use client'

import { type ComponentType, useState } from 'react'
import { Badge, Breadcrumbs, Note, PageHeader, Panel, StatCard } from '@tutla/design'
import type { SettingField, SettingValue } from '@/systems/settings/builder'
import type { TeamMember } from '@/lib/discord/servers'
import { IconBan, IconChat, IconClock, IconEmbed, IconForm, IconGift, IconInbox, IconInfo, IconLevel, IconLog, IconPointer, IconSettings, IconStar, IconTag, IconTicket, IconTrash, IconUserPlus, IconUsers } from '@/website/shared/icons'
import { SideNav } from '@/website/shared/side-nav'
import { inviteLinks } from '@/website/shared/links'
import { ServerPremiumCard, SettingCard, Team } from '@/systems/settings/tab'
import type { ServerPremiumState, SlotUsage } from '@/lib/account/server-premium'
import { ServerIcon } from './server-icon'
import { Autoresponder } from '@/systems/autoresponder/tab'
import { Embeds } from '@/systems/embeds/tab'
import { Greetings } from '@/systems/greetings/tab'
import { Logging } from '@/systems/logging/tab'
import { Starboards } from '@/systems/starboards/tab'
import type { FeatureProps } from './tab'
import { Forms, Submissions } from '@/systems/forms/tab'
import { Giveaways } from '@/systems/giveaways/tab'
import { Levels } from '@/systems/levels/tab'
import { AutoBan } from '@/systems/autoban/tab'
import { AutoDelete } from '@/systems/autodelete/tab'
import { AutoMessages } from '@/systems/automessages/tab'
import { AutoRoles, ReactionRoles } from '@/systems/roles/tab'
import { Tickets } from '@/systems/tickets/tab'
import { StaffOverview } from '@/systems/staff/tab'
import { Music } from '@/systems/music/tab'
import { Support } from '@/systems/support/tab'
import { AutomodTab, CommandsTab, ModCases, ModReports, ModSettingsTab } from '@/systems/moderation/tab'
import { StaffAutomation, StaffRoles, StaffScoring, StaffTasks } from '@/systems/staff/setup-tab'
import { text } from './ui'

interface Props {
  server: { id: string; name: string; icon: string | null; botIsAdmin: boolean }
  details: Record<string, string>
  dates: { created: string; joined: string }
  fields: SettingField[]
  values: Record<string, SettingValue>
  team: TeamMember[]
  canEditTeam: boolean
  serverPremium: ServerPremiumState
  premiumSlots: SlotUsage
  viewerHasPremium: boolean
  viewerId: string
  clientId: string
  features: Omit<FeatureProps, 'serverId'>
  /** The tab in the URL. */
  startTab?: string
}

interface Tab {
  id: string
  label: string
  Icon: typeof IconLog
  /** What it shows. The tabs of the server itself get other props, and are drawn below. */
  Tab?: ComponentType<FeatureProps>
}

const SECTIONS: { title: string; items: Tab[] }[] = [
  {
    title: 'Server',
    items: [
      { id: 'settings', label: 'Settings', Icon: IconSettings },
      { id: 'team', label: 'Team', Icon: IconUsers },
      { id: 'details', label: 'Details', Icon: IconInfo },
    ],
  },
  {
    title: 'Staff management 🔮',
    items: [
      { id: 'staff', label: 'Staff overview', Icon: IconUsers, Tab: StaffOverview },
      { id: 'staffroles', label: 'Roles & ladder', Icon: IconLevel, Tab: StaffRoles },
      { id: 'staffscoring', label: 'Scoring', Icon: IconStar, Tab: StaffScoring },
      { id: 'staffautomation', label: 'Automation', Icon: IconClock, Tab: StaffAutomation },
      { id: 'stafftasks', label: 'Tasks', Icon: IconInbox, Tab: StaffTasks },
    ],
  },
  {
    title: 'Moderation',
    items: [
      { id: 'cases', label: 'Cases 🔮', Icon: IconLog, Tab: ModCases },
      { id: 'reports', label: 'Reports 🔮', Icon: IconInbox, Tab: ModReports },
      { id: 'moderation', label: 'Moderation settings', Icon: IconBan, Tab: ModSettingsTab },
      { id: 'automod', label: 'Automod', Icon: IconSettings, Tab: AutomodTab },
      { id: 'commandrules', label: 'Commands', Icon: IconPointer, Tab: CommandsTab },
      { id: 'autodelete', label: 'Auto delete', Icon: IconTrash, Tab: AutoDelete },
      { id: 'autoban', label: 'Join guard', Icon: IconBan, Tab: AutoBan },
    ],
  },
  {
    title: 'Features',
    items: [
      { id: 'logging', label: 'Logging', Icon: IconLog, Tab: Logging },
      { id: 'greetings', label: 'Welcome & leave', Icon: IconUserPlus, Tab: Greetings },
      { id: 'starboards', label: 'Starboards', Icon: IconStar, Tab: Starboards },
      { id: 'autoresponder', label: 'Autoresponder', Icon: IconChat, Tab: Autoresponder },
      { id: 'support', label: 'Support messages', Icon: IconChat, Tab: Support },
      { id: 'automessages', label: 'Auto messages', Icon: IconClock, Tab: AutoMessages },
      { id: 'autoroles', label: 'Autoroles', Icon: IconTag, Tab: AutoRoles },
      { id: 'embeds', label: 'Embeds', Icon: IconEmbed, Tab: Embeds },
      { id: 'reactionroles', label: 'Reaction roles', Icon: IconPointer, Tab: ReactionRoles },
      { id: 'giveaways', label: 'Giveaways', Icon: IconGift, Tab: Giveaways },
      { id: 'levels', label: 'Levels', Icon: IconLevel, Tab: Levels },
      { id: 'music', label: 'Music', Icon: IconStar, Tab: Music },
    ],
  },
  {
    title: 'Forms',
    items: [
      { id: 'forms', label: 'All forms', Icon: IconForm, Tab: Forms },
      { id: 'submissions', label: 'Submissions', Icon: IconInbox, Tab: Submissions },
    ],
  },
  {
    title: 'Tickets',
    items: [{ id: 'tickets', label: 'Ticket panels', Icon: IconTicket, Tab: Tickets }],
  },
]
const TABS = SECTIONS.flatMap((s) => s.items)

const date = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })

export default function ServerPanel({ server, details, dates, fields, values, team, canEditTeam, serverPremium, premiumSlots, viewerHasPremium, viewerId, clientId, features, startTab }: Props) {
  const [tab, setTab] = useState(TABS.some((t) => t.id === startTab) ? startTab! : 'settings')
  const openTab = (id: string) => {
    setTab(id)
    window.history.replaceState(null, '', `?tab=${id}`)
  }
  const counts: Record<string, number> = {
    team: team.length,
    starboards: features.config.starboards.length,
    autoresponder: features.config.autoResponses.length,
    embeds: features.embeds.length,
    reactionroles: features.config.reactionRoles.length,
    giveaways: features.giveaways.filter((g) => !g.endedAt).length,
    autodelete: features.config.autoDelete.length,
    automessages: features.config.autoMessages.length,
    autoroles: features.config.autoRoles.roleIds.length + features.config.autoRoles.botRoleIds.length,
    forms: features.config.forms.length,
    submissions: features.submissions.filter((s) => s.status === 'open').length,
    tickets: features.config.ticketPanels.length,
    staff: features.staff.suggestions.length,
    stafftasks: features.staff.tasks.length,
    support: features.support.length,
    reports: features.moderation.openReports,
  }
  const props: FeatureProps = { ...features, serverId: server.id }
  const { inviteServer } = inviteLinks(clientId)
  const Feature = TABS.find((t) => t.id === tab)?.Tab

  return (
    <>
      <Breadcrumbs items={[{ label: 'Dashboard', href: '/dashboard' }, { label: server.name }]} style={{ marginBottom: 20 }} />
      <PageHeader
        icon={<ServerIcon name={server.name} src={server.icon} size={60} />}
        title={server.name}
        description={`${details.Members} members`}
        actions={!server.botIsAdmin && <Badge variant="outline" tone="warning">Missing permission</Badge>}
      />
      {!server.botIsAdmin && (
        <Note tone="warning" style={{ marginBottom: 20 }}>
          Tutla Assistant doesn&apos;t have the Administrator permission here, so moderation and some other commands may not work.{' '}
          {clientId && (
            <a href={`${inviteServer}&guild_id=${server.id}&disable_guild_select=true`} target="_blank" rel="noreferrer" style={{ color: 'inherit' }}>
              Grant it
            </a>
          )}
        </Note>
      )}

      <div className="tutla-sidebar-layout server-layout">
        <SideNav sections={SECTIONS} active={tab} counts={counts} onOpen={openTab} />
        <div>
          {tab === 'settings' && (
            <div style={{ display: 'grid', gap: 14, alignItems: 'start', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 380px), 1fr))' }}>
              <ServerPremiumCard serverId={server.id} state={serverPremium} slots={premiumSlots} canEdit={canEditTeam} viewerHasPremium={viewerHasPremium} viewerId={viewerId} />
              {fields.map((f) => <SettingCard key={f.key} serverId={server.id} field={f} saved={values[f.key]} />)}
            </div>
          )}
          {Feature && <Feature {...props} />}
          {tab === 'team' && <Team serverId={server.id} team={team} canEdit={canEditTeam} viewerId={viewerId} />}
          {tab === 'details' && (
            <>
              <div style={{ display: 'grid', gap: 14, gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))' }}>
                {Object.entries(details).map(([label, value]) => <StatCard key={label} label={label.toLowerCase()} value={value} />)}
              </div>
              <Panel style={{ marginTop: 14, display: 'flex', flexDirection: 'column', gap: 6 }}>
                <p style={text}>Server created: {date(dates.created)}</p>
                <p style={text}>Tutla Assistant joined: {date(dates.joined)}</p>
                <p style={text}>Server ID: {server.id}</p>
              </Panel>
            </>
          )}
        </div>
      </div>
    </>
  )
}
