'use client'

import { Badge, Button, Checkbox, Input, Select, Textarea } from '@tutla/design'
import { useState } from 'react'
import { render, sampleValues, templateError } from '@/lib/messages/template'
import { Items } from '@/website/dashboard/items'
import { MessageEditor, WithVariables } from '@/website/dashboard/message-editor'
import { type FeatureProps, Intro } from '@/website/dashboard/tab'
import { columns, Pick, row, stack, Status, text, useAction } from '@/website/dashboard/ui'
import { removeStarboard, updateStarboard } from './actions'
import type { StarboardConfig } from './types'

function StarboardForm({ item, close, serverId, channels, emojis, defaults, values }: FeatureProps & { item: StarboardConfig | null; close: () => void }) {
  const [value, setValue] = useState<StarboardConfig>(
    item ?? { id: 0, channelId: '', emoji: '⭐', emojiKey: '', threshold: 3, mode: 'board', size: 3, message: defaults.starboards.board, entry: defaults.entry, selfStar: false, enabled: true, messageId: null },
  )
  const { pending, result, run, clear } = useAction()
  const set = (change: Partial<StarboardConfig>) => {
    clear()
    setValue({ ...value, ...change })
  }
  const board = value.mode === 'board'
  const star = { ...values, emoji: emojis.find((e) => e.value === value.emoji)?.label ?? value.emoji, threshold: String(value.threshold || 1) }
  const entries = Array.from({ length: Math.min(Math.max(value.size || 1, 1), 10) }, (_, i) =>
    render(value.entry, { ...sampleValues('starEntry'), ...star, rank: String(i + 1), count: String((value.threshold || 1) + (value.size - i) * 2) }),
  ).join('\n\n')
  const wrongEntry = templateError(value.entry, 'starEntry')

  return (
    <div style={stack}>
      <div style={columns()}>
        <Select
          label="Type"
          value={value.mode}
          disabled={pending}
          options={[{ value: 'board', label: 'Board: one message with the top messages' }, { value: 'log', label: 'Log: a message for each one' }]}
          onChange={(e) => {
            const mode = e.target.value as 'board' | 'log'
            set({ mode, message: item?.mode === mode ? item.message : defaults.starboards[mode] })
          }}
        />
        <Pick label="Channel" value={value.channelId} options={channels} disabled={pending} none="Choose a channel" onChange={(channelId) => set({ channelId })} />
        <Input label="Reaction" value={value.emoji} disabled={pending} onChange={(e) => set({ emoji: e.target.value })} />
        {emojis.length > 0 && <Pick label="Or one of the server's emojis" value={emojis.some((e) => e.value === value.emoji) ? value.emoji : ''} options={emojis} disabled={pending} none="Standard emoji" onChange={(emoji) => set({ emoji: emoji || '⭐' })} />}
        <Input label="Reactions needed" type="number" min={1} max={1000} value={value.threshold || ''} disabled={pending} onChange={(e) => set({ threshold: Number(e.target.value) })} />
        {board && <Input label="Messages on the board" type="number" min={1} max={10} value={value.size || ''} disabled={pending} onChange={(e) => set({ size: Number(e.target.value) })} />}
      </div>
      {item && (item.emoji !== value.emoji || item.mode !== value.mode) && <p style={{ ...text, color: 'var(--state-warning-text)' }}>Changing the reaction or the type starts this starboard over.</p>}
      <div style={{ ...row, gap: 24 }}>
        <Checkbox label="On" checked={value.enabled} disabled={pending} onChange={(e) => set({ enabled: e.target.checked })} />
        <Checkbox label="Count the author's own reaction" checked={value.selfStar} disabled={pending} onChange={(e) => set({ selfStar: e.target.checked })} />
      </div>
      {board && (
        <WithVariables context="starEntry">
          <Textarea
            label="Each message on the board"
            rows={3}
            maxLength={1000}
            value={value.entry}
            disabled={pending}
            state={wrongEntry ? 'error' : 'default'}
            hint={wrongEntry ?? 'Goes where ${entries} is in the message below.'}
            onChange={(e) => set({ entry: e.target.value })}
          />
        </WithVariables>
      )}
      <MessageEditor
        key={value.mode}
        context={board ? 'starBoard' : 'starLog'}
        values={{ ...star, ...(board ? { entries } : {}) }}
        value={value.message}
        disabled={pending}
        onChange={(message) => set({ message })}
      />
      <div style={row}>
        <Button size="sm" disabled={pending} onClick={() => run(() => updateStarboard(serverId, item?.id ?? null, value), item ? undefined : close)}>{pending ? 'Saving…' : item ? 'Save starboard' : 'Make starboard'}</Button>
        {!item && <Button size="sm" variant="ghost" disabled={pending} onClick={close}>Cancel</Button>}
        <Status result={result} />
      </div>
    </div>
  )
}

export function Starboards(props: FeatureProps) {
  const channel = (id: string) => props.channels.find((c) => c.value === id)?.label ?? 'a deleted channel'
  const emoji = (e: string) => props.emojis.find((x) => x.value === e)?.label ?? e
  return (
    <div style={stack}>
      <Intro>
        Collects the messages that get the most of one reaction. A board is a single message that always shows the top ones. A log posts
        every message that gets enough.
      </Intro>
      <Items
        items={props.config.starboards}
        name={(s) => <>{emoji(s.emoji)} {s.mode === 'board' ? `Top ${s.size}` : 'Log'} {!s.enabled && <Badge variant="outline">Off</Badge>}</>}
        describe={(s) => `${s.threshold} or more reactions, in ${channel(s.channelId)}`}
        form={(item, close) => <StarboardForm {...props} item={item} close={close} />}
        add="New starboard"
        empty="There are no starboards yet."
        remove={(id) => removeStarboard(props.serverId, id)}
      />
    </div>
  )
}
