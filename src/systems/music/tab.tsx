'use client'

import { useState } from 'react'
import { Badge, Button, Checkbox, EmptyState, Input, Panel, Select } from '@tutla/design'
import { Entry, SaveRow, SureButton, when } from '@/website/dashboard/fields'
import { useForm } from '@/website/dashboard/form'
import { Intro, type FeatureProps } from '@/website/dashboard/tab'
import { columns, PickMany, row, stack, Status, text, title, useAction } from '@/website/dashboard/ui'
import { blockMusic, unblockMusic, updateMusicRules } from './actions'
import type { MusicBlockView, MusicRules } from './types'

const KINDS = { song: 'Song', word: 'Word in titles', user: 'Member' } as const

/** The music blacklist. Also for staff who may change it. */
export function MusicBlacklist({ serverId, blocks }: { serverId: string; blocks: MusicBlockView[] }) {
  const [kind, setKind] = useState<MusicBlockView['kind']>('song')
  const [value, setValue] = useState('')
  const [reason, setReason] = useState('')
  const { pending, result, run } = useAction()
  const hint = kind === 'song' ? 'A YouTube or Spotify link' : kind === 'user' ? 'Their ID' : 'Blocks every song with it in its title or artist'
  return (
    <div style={stack}>
      <Panel style={stack}>
        <h3 style={title}>Block something</h3>
        <div style={columns(200)}>
          <Select label="What" value={kind} options={Object.entries(KINDS).map(([v, l]) => ({ value: v, label: l }))} onChange={(e) => setKind(e.target.value as MusicBlockView['kind'])} />
          <Input label={KINDS[kind]} hint={hint} value={value} maxLength={300} onChange={(e) => setValue(e.target.value)} />
          <Input label="Why" value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} />
        </div>
        <div style={row}>
          <Button size="sm" disabled={pending || !value.trim()} onClick={() => run(async () => { const r = await blockMusic(serverId, kind, value, reason); if (r.ok) { setValue(''); setReason('') } return r })}>Block</Button>
          <Status result={result} done="Done" />
        </div>
      </Panel>
      {blocks.length === 0 ? <EmptyState>Nothing is blocked.</EmptyState> : blocks.map((b) => (
        <Panel key={b.id} style={row}>
          <Badge variant="outline">{KINDS[b.kind]}</Badge>
          <Entry name={b.kind === 'user' ? `${b.label} (${b.value})` : b.label}>{b.reason || 'No reason'} · {when(b.createdAt)}</Entry>
          <SureButton sure="Unblock?" disabled={pending} onClick={() => run(() => unblockMusic(serverId, b.id))}>Unblock</SureButton>
        </Panel>
      ))}
    </div>
  )
}

export function Music({ serverId, music, allRoles }: FeatureProps) {
  const form = useForm<MusicRules>(music.rules, (v) => updateMusicRules(serverId, v))
  const { value, set } = form
  return (
    <div style={stack}>
      <Intro>Who may control /player, how much one member may queue, and the songs, words and members that may not be played here.</Intro>
      <Panel style={stack}>
        <h3 style={title}>DJs</h3>
        <PickMany label="DJ roles" hint="Empty: everyone is a DJ. People who manage the server, and someone alone with the bot, always are." value={value.djRoleIds} options={allRoles} disabled={form.pending} onChange={(djRoleIds) => set({ djRoleIds })} />
        <div style={columns()}>
          <Select label="Only DJs may" {...form.choose('djMode')} options={[{ value: 'off', label: 'Nothing: everyone may do everything' }, { value: 'controls', label: 'Skip, stop, pause and change the queue' }, { value: 'all', label: 'Do anything, also play songs' }]} />
          <Input label="Most songs of one member in the queue" hint="0: no limit. Not for DJs." type="number" min={0} max={500} {...form.number('maxPerUser')} />
          <Input label="Longest song (minutes)" hint="0: no limit." type="number" min={0} max={1440} {...form.number('maxMinutes')} />
        </div>
        <Checkbox label="Anyone may skip a song they asked for" {...form.check('ownSkip')} />
        <SaveRow label="Save" form={form} />
      </Panel>
      <h3 style={title}>Blacklist</h3>
      <p style={text}>Staff with the &quot;music blacklist&quot; permission can also use /player blacklist.</p>
      <MusicBlacklist serverId={serverId} blocks={music.blocks} />
    </div>
  )
}
