'use client'

import { useState } from 'react'
import { Avatar, Button, Checkbox, EmptyState, Input, Panel, Select } from '@tutla/design'
import { type LeaderboardEntry, type LevelsConfig, MAX_LEVEL, xpForLevel } from './types'
import { clearLevels, setMemberXp, updateLevels } from './actions'
import { type FeatureProps, Intro } from '@/website/dashboard/tab'
import { Rows, SaveRow, SureButton } from '@/website/dashboard/fields'
import { MessageEditor } from '@/website/dashboard/message-editor'
import { columns, Pick, PickMany, row, stack, Status, text, title, useAction } from '@/website/dashboard/ui'
import { useForm } from '@/website/dashboard/form'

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
  const { pending, result, run } = useAction()
  return (
    <Panel style={stack}>
      <h3 style={title}>Leaderboard</h3>
      {leaderboard.rows.length === 0 ? <EmptyState>Nobody has any XP yet.</EmptyState> : leaderboard.rows.map((r, i) => <Member key={r.userId} entry={r} place={i + 1} serverId={serverId} />)}
      {leaderboard.total > leaderboard.rows.length && <p style={text}>And {num(leaderboard.total - leaderboard.rows.length)} more. See everyone with <code>/leaderboard</code> in Discord.</p>}
      {admin && leaderboard.total > 0 && (
        <div style={row}>
          <SureButton sure="Really take away all XP?" disabled={pending} onClick={() => run(() => clearLevels(serverId))}>Reset everyone</SureButton>
          <Status result={result} done="Everyone starts over" />
        </div>
      )}
    </Panel>
  )
}

export function Levels(props: FeatureProps) {
  const { serverId, config, channels, allChannels, roles, allRoles, values } = props
  const form = useForm<LevelsConfig>(config.levels, (value) => updateLevels(serverId, value))
  const { value, set, pending } = form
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
        <Checkbox label="On" {...form.check('enabled')} />
        <h3 style={title}>Earning XP</h3>
        <div style={columns(180)}>
          {number('Least XP for a message', 'minXp', 1000)}
          {number('Most XP for a message', 'maxXp', 1000)}
          {number('Seconds between messages that count', 'cooldown', 3600)}
          {number('XP for a minute in voice', 'voiceXp', 1000, 'With someone else there, and not deafened. 0 for none.')}
        </div>
        <div style={columns()}>
          <PickMany label="No XP in these channels" {...form.bind('ignoredChannels')} options={allChannels} />
          <PickMany label="No XP for these roles" {...form.bind('ignoredRoles')} options={allRoles} />
        </div>
        <Rows title="Boosts" {...form.bind('boosts')} blank={() => ({ roleId: '', percent: 50 })} add="Add boost" max={25}>
          {(b, fields) => (
            <div style={columns(180)}>
              <Pick label="Role" {...fields.bind('roleId')} options={allRoles} none="Choose a role" />
              <Input label="Extra XP (%)" type="number" min={0} max={1000} {...fields.number('percent')} />
            </div>
          )}
        </Rows>
        <h3 style={title}>Going up a level</h3>
        <Rows title="Roles for levels" {...form.bind('rewards')} blank={() => ({ level: 5, roleId: '' })} add="Add role" max={50}>
          {(r, fields) => (
            <div style={columns(180)}>
              <Input label="Level" type="number" min={1} max={MAX_LEVEL} {...fields.number('level')} />
              <Pick label="Role" {...fields.bind('roleId')} options={roles} none="Choose a role" />
            </div>
          )}
        </Rows>
        <Checkbox label="Keep the roles of lower levels" {...form.check('stack')} />
        <div style={columns()}>
          <Select
            label="Announce it"
            {...form.choose('announce')}
            options={[{ value: 'same', label: 'Where they wrote' }, { value: 'channel', label: 'In one channel' }, { value: 'dm', label: 'In a direct message' }, { value: 'off', label: "Don't" }]}
          />
          {value.announce === 'channel' && <Pick label="Channel" {...form.pick('channelId')} options={channels} none="Choose a channel" />}
        </div>
        {value.announce !== 'off' && <MessageEditor context="levelUp" values={values} {...form.bind('message')} />}
        <SaveRow label="Save levels" form={form} />
      </Panel>
      <Board {...props} />
    </div>
  )
}
