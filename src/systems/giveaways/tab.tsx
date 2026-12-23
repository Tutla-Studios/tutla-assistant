'use client'

import { useState } from 'react'
import { Badge, Button, EmptyState, Input, Panel, Textarea } from '@tutla/design'
import type { GiveawayEntryView } from './types'
import { finishGiveaway, newGiveaway, redrawGiveaway, removeGiveaway } from './actions'
import { type FeatureProps, Intro } from '@/website/dashboard/tab'
import { Duration, labelOf, SaveRow, useDraft } from '@/website/dashboard/fields'
import { columns, Pick, PickMany, row, stack, Status, text, title, useAction } from '@/website/dashboard/ui'

const when = (iso: string) => `${new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' })} UTC`

function NewGiveaway({ serverId, channels, allRoles, close }: FeatureProps & { close: () => void }) {
  const { pending, result, run, clear } = useAction()
  const [value, set] = useDraft({ prize: '', description: '', channelId: '', winners: 1, minutes: 1440, requiredRoleIds: [] as string[] }, clear)
  return (
    <Panel style={stack}>
      <div style={columns()}>
        <Input label="Prize" value={value.prize} maxLength={200} disabled={pending} onChange={(e) => set({ prize: e.target.value })} />
        <Pick label="Channel" value={value.channelId} options={channels} none="Choose a channel" disabled={pending} onChange={(channelId) => set({ channelId })} />
        <Duration label="Runs for" hint="At most 60 days." base="minute" units={['minute', 'hour', 'day']} value={value.minutes} disabled={pending} onChange={(minutes) => set({ minutes })} />
        <Input label="Winners" type="number" min={1} max={20} value={value.winners} disabled={pending} onChange={(e) => set({ winners: Number(e.target.value) })} />
        <PickMany label="Only for these roles" hint="One of them is enough. Empty means everyone." values={value.requiredRoleIds} options={allRoles} disabled={pending} onChange={(requiredRoleIds) => set({ requiredRoleIds })} />
      </div>
      <Textarea label="Description (optional)" rows={2} maxLength={1500} value={value.description} disabled={pending} onChange={(e) => set({ description: e.target.value })} />
      <SaveRow label="Start giveaway" pending={pending} result={result} save={() => run(() => newGiveaway(serverId, value), close)} onCancel={close} />
    </Panel>
  )
}

function Giveaway({ g, serverId, channel }: { g: GiveawayEntryView; serverId: string; channel: string }) {
  const [sure, setSure] = useState(false)
  const { pending, result, run } = useAction()
  return (
    <Panel style={stack}>
      <div style={row}>
        <div style={{ flex: 1, minWidth: 180 }}>
          <div style={{ ...title, fontSize: '0.86rem', overflowWrap: 'anywhere' }}>{g.prize} {g.endedAt && <Badge variant="outline" tone="muted">Over</Badge>}</div>
          <div style={{ ...text, fontSize: '0.74rem', overflowWrap: 'anywhere' }}>
            {g.entries.toLocaleString('en')} {g.entries === 1 ? 'entry' : 'entries'} in {channel}, hosted by {g.hostName}. {g.endedAt ? `Ended ${when(g.endedAt)}. Won by ${g.winnerNames.join(', ') || 'nobody'}.` : `Ends ${when(g.endsAt)}, with ${g.winners} ${g.winners === 1 ? 'winner' : 'winners'}.`}
            {g.url && <> <a href={g.url} target="_blank" rel="noreferrer" style={{ color: 'var(--text-gold)' }}>Open in Discord</a></>}
          </div>
        </div>
        {g.endedAt
          ? <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(() => redrawGiveaway(serverId, g.id))}>Draw another winner</Button>
          : <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(() => finishGiveaway(serverId, g.id))}>End now</Button>}
        <Button size="sm" variant="danger" disabled={pending} onBlur={() => setSure(false)} onClick={() => (sure ? run(() => removeGiveaway(serverId, g.id)) : setSure(true))}>{sure ? 'Really delete?' : 'Delete'}</Button>
      </div>
      {result && !result.ok && <Status result={result} />}
    </Panel>
  )
}

export function Giveaways(props: FeatureProps) {
  const [open, setOpen] = useState(false)
  return (
    <div style={stack}>
      <Intro>Members press a button to enter, and winners are drawn when the time is up. In Discord, use <code>/giveaway</code>. A giveaway is forgotten 30 days after it ended.</Intro>
      {open ? <NewGiveaway {...props} close={() => setOpen(false)} /> : <div><Button size="sm" onClick={() => setOpen(true)}>New giveaway</Button></div>}
      {props.giveaways.length === 0 && !open && <EmptyState>There are no giveaways yet.</EmptyState>}
      {props.giveaways.map((g) => <Giveaway key={g.id} g={g} serverId={props.serverId} channel={labelOf(props.allChannels, g.channelId, 'a deleted channel')} />)}
    </div>
  )
}
