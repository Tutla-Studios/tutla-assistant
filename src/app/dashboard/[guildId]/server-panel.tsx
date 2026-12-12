'use client'

import { useEffect, useRef, useState } from 'react'
import { Avatar, Badge, Breadcrumbs, Button, Checkbox, EmptyState, Input, Note, PageHeader, Panel, Select, StatCard } from '@tutla/design'
import type { SettingField, SettingValue } from '@/bot/settings/builder'
import type { TeamMember } from '@/lib/servers'
import { IconChat, IconEmbed, IconInfo, IconLog, IconSettings, IconStar, IconUserPlus, IconUsers } from '../../icons'
import { inviteLinks } from '../../site'
import { addMember, removeMember, updateSetting } from '../actions'
import { ServerIcon } from '../server-icon'
import { Autoresponder, Embeds, Greetings, Logging, Starboards, type FeatureProps } from './features'
import { row, text, title, useAction } from './ui'

interface Props {
  server: { id: string; name: string; icon: string | null; botIsAdmin: boolean }
  details: Record<string, string>
  dates: { created: string; joined: string }
  fields: SettingField[]
  values: Record<string, SettingValue>
  team: TeamMember[]
  canEditTeam: boolean
  viewerId: string
  clientId: string
  features: Omit<FeatureProps, 'serverId'>
  /** The tab in the URL. */
  startTab?: string
}

function SettingCard({ serverId, field, saved }: { serverId: string; field: SettingField; saved: SettingValue | undefined }) {
  const initial = saved ?? (field.kind === 'toggle' ? false : '')
  const [value, setValue] = useState<SettingValue>(initial)
  const { pending, result, run, clear } = useAction()
  const changed = value !== initial
  const edit = (next: SettingValue) => {
    clear()
    setValue(next)
  }
  // A channel or role that was deleted, or that the server no longer sends.
  const missing = field.kind === 'select' && saved !== undefined && !field.options.some((o) => o.value === saved)

  return (
    <Panel style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div>
        <h3 style={title}>{field.label}</h3>
        <p style={text}>{field.description}</p>
      </div>
      {field.kind === 'select' && (
        <Select
          aria-label={field.label}
          placeholder="Not set"
          value={missing && !changed ? '' : String(value)}
          options={field.options}
          disabled={pending}
          onChange={(e) => edit(e.target.value)}
        />
      )}
      {field.kind === 'text' && (
        <Input aria-label={field.label} placeholder="Not set" value={String(value)} maxLength={field.maxLength} disabled={pending} onChange={(e) => edit(e.target.value)} />
      )}
      {field.kind === 'toggle' && <Checkbox label="On" checked={value === true} disabled={pending} onChange={(e) => edit(e.target.checked)} />}

      {missing && !changed && <Note tone="warning">What was chosen here no longer exists. Pick another one, or clear it.</Note>}
      <div style={row}>
        <Button size="sm" disabled={pending || !changed || value === ''} onClick={() => run(() => updateSetting(serverId, field.key, value))}>
          {pending ? 'Saving…' : 'Save'}
        </Button>
        {saved !== undefined && (
          <Button
            size="sm"
            variant="ghost"
            disabled={pending}
            onClick={() => run(() => updateSetting(serverId, field.key, null), () => setValue(field.kind === 'toggle' ? false : ''))}
          >
            Clear
          </Button>
        )}
        <span role="status" style={{ ...text, color: result?.ok ? 'var(--state-success-text)' : 'var(--state-error-text)' }}>
          {result && (result.ok ? 'Saved' : result.error)}
        </span>
      </div>
    </Panel>
  )
}

function Team({ serverId, team, canEdit, viewerId }: { serverId: string; team: TeamMember[]; canEdit: boolean; viewerId: string }) {
  const [username, setUsername] = useState('')
  const { pending, result, run } = useAction()

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <p style={{ ...text, maxWidth: '70ch' }}>
        Team members can change this server&apos;s Tutla Assistant settings. They only need a Tutla account: they don&apos;t have
        to be in the Discord server. Members with the Manage Server permission can already do this, and only they can change the team.
      </p>
      {canEdit && (
        <Panel>
          <form
            style={{ ...row, alignItems: 'flex-end' }}
            onSubmit={(e) => {
              e.preventDefault()
              run(() => addMember(serverId, username), () => setUsername(''))
            }}
          >
            <Input
              label="Tutla username"
              placeholder="username"
              prefix="@"
              value={username}
              disabled={pending}
              onChange={(e) => setUsername(e.target.value)}
              style={{ flex: '1 1 220px' }}
            />
            <Button type="submit" size="sm" disabled={pending || !username.trim()}>{pending ? 'Working…' : 'Add to team'}</Button>
          </form>
          {result && !result.ok && <p role="alert" style={{ ...text, marginTop: 10, color: 'var(--state-error-text)' }}>{result.error}</p>}
        </Panel>
      )}
      {team.length === 0 ? (
        <EmptyState>Nobody is on the team yet.</EmptyState>
      ) : (
        team.map((m) => (
          <Panel key={m.id} style={{ ...row, padding: '14px 18px' }}>
            <Avatar name={m.name} src={m.avatarUrl} size={36} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ ...title, fontSize: '0.86rem', overflowWrap: 'anywhere' }}>{m.name}</div>
              <div style={{ ...text, fontSize: '0.74rem' }}>@{m.username}{m.id === viewerId && ' (you)'}</div>
            </div>
            {canEdit && (
              <Button size="sm" variant="danger" disabled={pending} onClick={() => run(() => removeMember(serverId, m.id))}>
                Remove<span style={{ position: 'absolute', clipPath: 'inset(50%)', width: 1, height: 1, overflow: 'hidden' }}> {m.name}</span>
              </Button>
            )}
          </Panel>
        ))
      )}
    </div>
  )
}

const SECTIONS = [
  {
    title: 'Server',
    items: [
      { id: 'settings', label: 'Settings', Icon: IconSettings },
      { id: 'team', label: 'Team', Icon: IconUsers },
      { id: 'details', label: 'Details', Icon: IconInfo },
    ],
  },
  {
    title: 'Features',
    items: [
      { id: 'logging', label: 'Logging', Icon: IconLog },
      { id: 'greetings', label: 'Welcome & leave', Icon: IconUserPlus },
      { id: 'starboards', label: 'Starboards', Icon: IconStar },
      { id: 'autoresponder', label: 'Autoresponder', Icon: IconChat },
      { id: 'embeds', label: 'Embeds', Icon: IconEmbed },
    ],
  },
]
const TABS = SECTIONS.flatMap((s) => s.items)

/** The design system's sidebar, with more than one section. Links, so a page can be opened in a new tab. */
function PanelNav({ active, counts, onOpen }: { active: string; counts: Record<string, number>; onOpen: (id: string) => void }) {
  const ref = useRef<HTMLElement>(null)
  // On a phone it's a bar that scrolls sideways: bring the open page into view.
  useEffect(() => {
    const nav = ref.current
    const item = nav?.querySelector<HTMLElement>('[aria-current]')
    if (nav && item) nav.scrollLeft += item.getBoundingClientRect().left - nav.getBoundingClientRect().left - (nav.clientWidth - item.offsetWidth) / 2
  }, [active])
  return (
    <aside ref={ref} className="tutla-sidebar server-nav">
      {SECTIONS.map(({ title, items }) => (
        <div key={title}>
          <div className="tutla-sidebar-title">{title}</div>
          <nav aria-label={title}>
            {items.map(({ id, label, Icon }) => (
              <a
                key={id}
                href={`?tab=${id}`}
                aria-current={id === active ? 'page' : undefined}
                onClick={(e) => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
                  e.preventDefault()
                  onOpen(id)
                }}
              >
                <Icon width={16} height={16} style={{ flexShrink: 0 }} />
                {label}
                {counts[id] > 0 && <span className="server-nav-count">{counts[id]}</span>}
              </a>
            ))}
          </nav>
        </div>
      ))}
    </aside>
  )
}

const date = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })

export default function ServerPanel({ server, details, dates, fields, values, team, canEditTeam, viewerId, clientId, features, startTab }: Props) {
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
  }
  const props: FeatureProps = { ...features, serverId: server.id }
  const { inviteServer } = inviteLinks(clientId)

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
        <PanelNav active={tab} counts={counts} onOpen={openTab} />
        <div>
          {tab === 'settings' && (
            <div style={{ display: 'grid', gap: 14, alignItems: 'start', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 380px), 1fr))' }}>
              {fields.map((f) => <SettingCard key={f.key} serverId={server.id} field={f} saved={values[f.key]} />)}
            </div>
          )}
          {tab === 'logging' && <Logging {...props} />}
          {tab === 'greetings' && <Greetings {...props} />}
          {tab === 'starboards' && <Starboards {...props} />}
          {tab === 'autoresponder' && <Autoresponder {...props} />}
          {tab === 'embeds' && <Embeds {...props} />}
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
