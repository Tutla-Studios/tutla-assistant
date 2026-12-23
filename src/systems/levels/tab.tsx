'use client'

import { useState } from 'react'
import { Avatar, Button, Checkbox, EmptyState, Input, Panel, Select } from '@tutla/design'
import { type LeaderboardEntry, type LevelsConfig, MAX_LEVEL, xpForLevel } from './types'
import { clearLevels, setMemberXp, updateLevels } from './actions'
import { type FeatureProps, Intro } from '@/website/dashboard/tab'
import { Rows, SaveRow, useDraft } from '@/website/dashboard/fields'
import { MessageEditor } from '@/website/dashboard/message-editor'
import { columns, Pick, PickMany, row, stack, Status, text, title, useAction } from '@/website/dashboard/ui'

const num = (n: number) => n.toLocaleString('en')

function Member({ entry, place, serverId }: { entry: LeaderboardEntry; place: number; serverId: string }) {
  const [open, setOpen] = useState(false)
  const [level, setLevel] = useState(String(entry.level))
  const { pending, result, run } = useAction()
  const valid = /^\d+$/.test(level) && Number(level) <= MAX_LEVEL
  return (
    <div style={{ ...stack, gap: 8, borderTop: '1px solid var(--border-1)', paddingTop: 10 }}>
      <div style={row}>
        <span style={{ ...text, width: 24 }}>{place}</span>
        <Avatar name={entry.name} src={entry.avatarUrl} size={30} />
        <div style={{ flex: 1, minWidth: 140 }}>
          <div style={{ ...title, fontSize: '0.82rem', overflowWrap: 'anywhere' }}>{entry.name}</div>
          <div style={{ ...text, fontSize: '0.72rem' }}>Level {entry.level} · {num(entry.xp)} XP · {num(entry.messages)} messages · {num(entry.voiceMinutes)} voice minutes</div>
        </div>
        <Button size="sm" variant="ghost" aria-expanded={open} aria-label={`Change the level of ${entry.name}`} onClick={() => setOpen(!open)}>{open ? 'Close' : 'Change'}</Button>
      </div>
      {open && (
        <div style={{ ...row, alignItems: 'flex-end' }}>
          <Input label="Level" type="number" min={0} max={MAX_LEVEL} value={level} disabled={pending} onChange={(e) => setLevel(e.target.value)} style={{ maxWidth: 160 }} />
          <Button size="sm" disabled={pending || !valid} onClick={() => run(() => setMemberXp(serverId, entry.userId, xpForLevel(Number(level))))}>{pending ? 'Saving…' : 'Set level'}</Button>
          <Status result={result} />
        </div>
      )}
    </div>
  )
}

function Board({ serverId, leaderboard, admin }: FeatureProps) {
  const [sure, setSure] = useState(false)
  const { pending, result, run } = useAction()
  return (
    <Panel style={stack}>
      <h3 style={title}>Leaderboard</h3>
      {leaderboard.rows.length === 0 ? <EmptyState>Nobody has any XP yet.</EmptyState> : leaderboard.rows.map((r, i) => <Member key={r.userId} entry={r} place={i + 1} serverId={serverId} />)}
      {leaderboard.total > leaderboard.rows.length && <p style={text}>And {num(leaderboard.total - leaderboard.rows.length)} more. See everyone with <code>/leaderboard</code> in Discord.</p>}
      {admin && leaderboard.total > 0 && (
        <div style={row}>
          <Button size="sm" variant="danger" disabled={pending} onBlur={() => setSure(false)} onClick={() => (sure ? run(() => clearLevels(serverId)) : setSure(true))}>{sure ? 'Really take away all XP?' : 'Reset everyone'}</Button>
          <Status result={result} done="Everyone starts over" />
        </div>
      )}
    </Panel>
  )
}

export function Levels(props: FeatureProps) {
  const { serverId, config, channels, allChannels, roles, allRoles, values } = props
  const { pending, result, run, clear } = useAction()
  const [value, set] = useDraft<LevelsConfig>(config.levels, clear)
  const number = (label: string, key: 'minXp' | 'maxXp' | 'cooldown' | 'voiceXp', max: number, hint?: string) => (
    <Input label={label} hint={hint} type="number" min={0} max={max} value={value[key]} disabled={pending} onChange={(e) => set({ [key]: Number(e.target.value) })} />
  )
  return (
    <div style={stack}>
      <Intro>
        Members earn XP by writing and talking, and go up in level. They see theirs with <code>/level</code>, and everyone&apos;s with{' '}
        <code>/leaderboard</code>. Change somebody&apos;s XP with <code>/xp</code>.
      </Intro>
      <Panel style={stack}>
        <Checkbox label="On" checked={value.enabled} disabled={pending} onChange={(e) => set({ enabled: e.target.checked })} />
        <h3 style={title}>Earning XP</h3>
        <div style={columns(180)}>
          {number('Least XP for a message', 'minXp', 1000)}
          {number('Most XP for a message', 'maxXp', 1000)}
          {number('Seconds between messages that count', 'cooldown', 3600)}
          {number('XP for a minute in voice', 'voiceXp', 1000, 'With someone else there, and not deafened. 0 for none.')}
        </div>
        <div style={columns()}>
          <PickMany label="No XP in these channels" values={value.ignoredChannels} options={allChannels} disabled={pending} onChange={(ignoredChannels) => set({ ignoredChannels })} />
          <PickMany label="No XP for these roles" values={value.ignoredRoles} options={allRoles} disabled={pending} onChange={(ignoredRoles) => set({ ignoredRoles })} />
        </div>
        <Rows title="Boosts" values={value.boosts} blank={() => ({ roleId: '', percent: 50 })} add="Add boost" max={25} disabled={pending} onChange={(boosts) => set({ boosts })}>
          {(b, change) => (
            <div style={columns(180)}>
              <Pick label="Role" value={b.roleId} options={allRoles} none="Choose a role" disabled={pending} onChange={(roleId) => change({ roleId })} />
              <Input label="Extra XP (%)" type="number" min={0} max={1000} value={b.percent} disabled={pending} onChange={(e) => change({ percent: Number(e.target.value) })} />
            </div>
          )}
        </Rows>
        <h3 style={title}>Going up a level</h3>
        <Rows title="Roles for levels" values={value.rewards} blank={() => ({ level: 5, roleId: '' })} add="Add role" max={50} disabled={pending} onChange={(rewards) => set({ rewards })}>
          {(r, change) => (
            <div style={columns(180)}>
              <Input label="Level" type="number" min={1} max={MAX_LEVEL} value={r.level} disabled={pending} onChange={(e) => change({ level: Number(e.target.value) })} />
              <Pick label="Role" value={r.roleId} options={roles} none="Choose a role" disabled={pending} onChange={(roleId) => change({ roleId })} />
            </div>
          )}
        </Rows>
        <Checkbox label="Keep the roles of lower levels" checked={value.stack} disabled={pending} onChange={(e) => set({ stack: e.target.checked })} />
        <div style={columns()}>
          <Select
            label="Announce it"
            value={value.announce}
            disabled={pending}
            options={[{ value: 'same', label: 'Where they wrote' }, { value: 'channel', label: 'In one channel' }, { value: 'dm', label: 'In a direct message' }, { value: 'off', label: "Don't" }]}
            onChange={(e) => set({ announce: e.target.value as LevelsConfig['announce'] })}
          />
          {value.announce === 'channel' && <Pick label="Channel" value={value.channelId ?? ''} options={channels} none="Choose a channel" disabled={pending} onChange={(id) => set({ channelId: id || null })} />}
        </div>
        {value.announce !== 'off' && <MessageEditor context="levelUp" values={values} value={value.message} disabled={pending} onChange={(message) => set({ message })} />}
        <SaveRow label="Save levels" pending={pending} result={result} save={() => run(() => updateLevels(serverId, value))} />
      </Panel>
      <Board {...props} />
    </div>
  )
}
