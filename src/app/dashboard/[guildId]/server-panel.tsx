'use client'

import { useState, useTransition, type CSSProperties } from 'react'
import { Avatar, Badge, Breadcrumbs, Button, Checkbox, EmptyState, Input, Note, PageHeader, Panel, Select, StatCard, Tabs } from '@tutla/design'
import type { SettingField, SettingValue } from '@/bot/settings/builder'
import type { TeamMember } from '@/lib/servers'
import { inviteLinks } from '../../site'
import { addMember, removeMember, updateSetting, type ActionResult } from '../actions'
import { ServerIcon } from '../server-icon'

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
}

const text: CSSProperties = { color: 'var(--text-body)', fontSize: '0.8rem', lineHeight: 1.7, margin: 0 }
const title: CSSProperties = { margin: 0, fontSize: '0.95rem', fontWeight: 800, color: 'var(--text-strong)' }
const row: CSSProperties = { display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 12 }

/** Runs a server action, and keeps its error and whether it is still going. */
function useAction() {
  const [pending, start] = useTransition()
  const [result, setResult] = useState<ActionResult | null>(null)
  const run = (action: () => Promise<ActionResult>, onSuccess?: () => void) =>
    start(async () => {
      setResult(null)
      const outcome = await action().catch((): ActionResult => ({ ok: false, error: 'Could not reach the server. Please try again.' }))
      setResult(outcome)
      if (outcome.ok) onSuccess?.()
    })
  return { pending, result, run, clear: () => setResult(null) }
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

const TABS = [
  { id: 'settings', label: 'Settings' },
  { id: 'team', label: 'Team' },
  { id: 'details', label: 'Details' },
]

const date = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })

export default function ServerPanel({ server, details, dates, fields, values, team, canEditTeam, viewerId, clientId }: Props) {
  const [tab, setTab] = useState('settings')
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

      <Tabs items={TABS.map((t) => (t.id === 'team' ? { ...t, count: team.length } : t))} active={tab} onChange={setTab} style={{ marginBottom: 22 }} />

      {tab === 'settings' && (
        <div style={{ display: 'grid', gap: 14, alignItems: 'start', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 380px), 1fr))' }}>
          {fields.map((f) => <SettingCard key={f.key} serverId={server.id} field={f} saved={values[f.key]} />)}
        </div>
      )}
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
    </>
  )
}
