'use client'

import { useState } from 'react'
import { Avatar, Button, Checkbox, EmptyState, Input, Note, Panel, Select } from '@tutla/design'
import type { TeamMember } from '@/lib/discord/servers'
import { Entry } from '@/website/dashboard/fields'
import { row, stack, Status, text, title, useAction } from '@/website/dashboard/ui'
import { activatePremium, addMember, deactivatePremium, removeMember, updateSetting } from './actions'
import type { ServerPremiumState, SlotUsage } from '@/lib/account/server-premium'
import type { SettingField, SettingValue } from './builder'

export function SettingCard({ serverId, field, saved }: { serverId: string; field: SettingField; saved: SettingValue | undefined }) {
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
    <Panel style={stack}>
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
        <Status result={result} />
      </div>
    </Panel>
  )
}

/** Premium for the whole server: who activated it, and turning it on or off. */
export function ServerPremiumCard({ serverId, state, slots, canEdit, viewerHasPremium, viewerId }: {
  serverId: string
  state: ServerPremiumState
  /** The viewer's own activations. */
  slots: SlotUsage
  /** Manages the server. */
  canEdit: boolean
  viewerHasPremium: boolean
  viewerId: string
}) {
  const { pending, result, run } = useAction()
  const by = state.activatedBy
  const mine = by?.id === viewerId
  const paused = state.paused === 'no-premium'
    ? `Paused: @${by?.username} no longer has Tutla Premium.`
    : state.paused === 'not-admin'
      ? `Paused: @${by?.username} no longer manages this server.`
      : null

  return (
    <Panel style={stack}>
      <div>
        <h3 style={title}>Premium for this server {state.active && '🔮'}</h3>
        <p style={text}>
          An administrator with Tutla Premium can turn on the premium modules for everyone here: staff management, cases, the DJ role
          and support messages. They stay on for as long as that administrator has premium.
        </p>
      </div>
      {by && (
        <div style={row}>
          <Avatar name={by.name} src={by.avatarUrl} size={28} />
          <p style={text}>
            {state.active ? 'Activated' : 'Was activated'} by {by.name} (@{by.username}){mine && ' (you)'}
            {state.activatedAt && ` on ${new Date(state.activatedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}`}.
          </p>
        </div>
      )}
      {paused && (
        <Note tone="warning">
          {paused} Settings and data are kept. {viewerHasPremium && canEdit ? 'You can activate it with your premium instead.' : 'Another administrator with premium can activate it again.'}
        </Note>
      )}
      {canEdit && (
        <div style={row}>
          {(!state.active || !mine) && viewerHasPremium && (
            <Button size="sm" disabled={pending} onClick={() => run(() => activatePremium(serverId))}>
              {pending ? 'Working…' : by ? 'Activate with my premium' : 'Activate premium'}
            </Button>
          )}
          {by && (
            <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(() => deactivatePremium(serverId))}>
              Deactivate
            </Button>
          )}
          {!viewerHasPremium && !state.active && (
            <a href="/premium" style={{ ...text, color: 'var(--text-link, inherit)' }}>Get Tutla Premium to activate it</a>
          )}
          <Status result={result} />
        </div>
      )}
      {canEdit && viewerHasPremium && (
        <p style={text}>
          You have activated premium on {slots.used} {slots.total === null ? '' : `of ${slots.total} `}server{(slots.total ?? slots.used) === 1 ? '' : 's'} your plan allows.
        </p>
      )}
    </Panel>
  )
}

export function Team({ serverId, team, canEdit, viewerId }: { serverId: string; team: TeamMember[]; canEdit: boolean; viewerId: string }) {
  const [username, setUsername] = useState('')
  const { pending, result, run } = useAction()

  return (
    <div style={stack}>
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
              style={{ flex: '1 1 220px', minWidth: 0 }}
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
            <Entry name={m.name} minWidth={0}>@{m.username}{m.id === viewerId && ' (you)'}</Entry>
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
