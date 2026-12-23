'use client'

import { useState } from 'react'
import { Badge, Button, EmptyState, Input, Panel, Textarea } from '@tutla/design'
import type { GiveawayEntryView } from './types'
import { finishGiveaway, newGiveaway, redrawGiveaway, removeGiveaway } from './actions'
import { type FeatureProps, Intro } from '@/website/dashboard/tab'
import { Duration, SaveRow, Entry, plural, when, DiscordLink, SureButton, channelName } from '@/website/dashboard/fields'
import { columns, Pick, PickMany, row, stack, Status, useAction } from '@/website/dashboard/ui'
import { useForm } from '@/website/dashboard/form'

function NewGiveaway({ serverId, channels, allRoles, close }: FeatureProps & { close: () => void }) {
  const form = useForm({ prize: '', description: '', channelId: '', winners: 1, minutes: 1440, requiredRoleIds: [] as string[] }, (value) => newGiveaway(serverId, value), close)
  return (
    <Panel style={stack}>
      <div style={columns()}>
        <Input label="Prize" {...form.text('prize')} maxLength={200} />
        <Pick label="Channel" {...form.bind('channelId')} options={channels} none="Choose a channel" />
        <Duration label="Runs for" hint="At most 60 days." base="minute" units={['minute', 'hour', 'day']} {...form.bind('minutes')} />
        <Input label="Winners" type="number" min={1} max={20} {...form.number('winners')} />
        <PickMany label="Only for these roles" hint="One of them is enough. Empty means everyone." {...form.bind('requiredRoleIds')} options={allRoles} />
      </div>
      <Textarea label="Description (optional)" rows={2} maxLength={1500} {...form.text('description')} />
      <SaveRow label="Start giveaway" form={form} />
    </Panel>
  )
}

function Giveaway({ g, serverId, channel }: { g: GiveawayEntryView; serverId: string; channel: string }) {
  const { pending, result, run } = useAction()
  return (
    <Panel style={stack}>
      <div style={row}>
        <Entry name={<>{g.prize} {g.endedAt && <Badge variant="outline" tone="muted">Over</Badge>}</>}>
          {plural(g.entries, 'entry', 'entries')} in {channel}, hosted by {g.hostName}. {g.endedAt ? `Ended ${when(g.endedAt)}. Won by ${g.winnerNames.join(', ') || 'nobody'}.` : `Ends ${when(g.endsAt)}, with ${plural(g.winners, 'winner')}.`}
          {g.url && <> <DiscordLink url={g.url} /></>}
        </Entry>
        {g.endedAt
          ? <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(() => redrawGiveaway(serverId, g.id))}>Draw another winner</Button>
          : <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(() => finishGiveaway(serverId, g.id))}>End now</Button>}
        <SureButton sure="Really delete?" disabled={pending} onClick={() => run(() => removeGiveaway(serverId, g.id))}>Delete</SureButton>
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
      {props.giveaways.map((g) => <Giveaway key={g.id} g={g} serverId={props.serverId} channel={channelName(props.allChannels, g.channelId)} />)}
    </div>
  )
}
