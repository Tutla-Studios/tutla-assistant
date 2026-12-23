'use client'

import { Checkbox, Input, Select, Textarea } from '@tutla/design'
import { render, sampleValues, templateError } from '@/lib/messages/template'
import { Items } from '@/website/dashboard/items'
import { MessageEditor, WithVariables } from '@/website/dashboard/message-editor'
import { type FeatureProps, type FormProps, Intro } from '@/website/dashboard/tab'
import { columns, Pick, stack, text, checks } from '@/website/dashboard/ui'
import { removeStarboard, updateStarboard } from './actions'
import type { StarboardConfig } from './types'
import { useItemForm } from '@/website/dashboard/form'
import { SaveRow, OffBadge, channelName } from '@/website/dashboard/fields'

function StarboardForm(props: FormProps<StarboardConfig>) {
  const { item, channels, emojis, defaults, values } = props
  const form = useItemForm<StarboardConfig>(props, { id: 0, channelId: '', emoji: '⭐', emojiKey: '', threshold: 3, mode: 'board', size: 3, message: defaults.starboards.board, entry: defaults.entry, selfStar: false, enabled: true, messageId: null }, updateStarboard)
  const { value, set, pending } = form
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
        <Pick label="Channel" {...form.bind('channelId')} options={channels} none="Choose a channel" />
        <Input label="Reaction" {...form.text('emoji')} />
        {emojis.length > 0 && <Pick label="Or one of the server's emojis" value={emojis.some((e) => e.value === value.emoji) ? value.emoji : ''} options={emojis} disabled={pending} none="Standard emoji" onChange={(emoji) => set({ emoji: emoji || '⭐' })} />}
        <Input label="Reactions needed" type="number" min={1} max={1000} {...form.number('threshold')} value={value.threshold || ''} />
        {board && <Input label="Messages on the board" type="number" min={1} max={10} {...form.number('size')} value={value.size || ''} />}
      </div>
      {item && (item.emoji !== value.emoji || item.mode !== value.mode) && <p style={{ ...text, color: 'var(--state-warning-text)' }}>Changing the reaction or the type starts this starboard over.</p>}
      <div style={checks}>
        <Checkbox label="On" {...form.check('enabled')} />
        <Checkbox label="Count the author's own reaction" {...form.check('selfStar')} />
      </div>
      {board && (
        <WithVariables context="starEntry">
          <Textarea
            label="Each message on the board"
            rows={3}
            maxLength={1000}
            {...form.text('entry')}
            state={wrongEntry ? 'error' : 'default'}
            hint={wrongEntry ?? 'Goes where ${entries} is in the message below.'}
          />
        </WithVariables>
      )}
      <MessageEditor
        key={value.mode}
        context={board ? 'starBoard' : 'starLog'}
        values={{ ...star, ...(board ? { entries } : {}) }}
        {...form.bind('message')}
      />
      <SaveRow label={item ? 'Save starboard' : 'Make starboard'} form={form} />
    </div>
  )
}

export function Starboards(props: FeatureProps) {
  const emoji = (e: string) => props.emojis.find((x) => x.value === e)?.label ?? e
  return (
    <div style={stack}>
      <Intro>
        Collects the messages that get the most of one reaction. A board is a single message that always shows the top ones. A log posts
        every message that gets enough.
      </Intro>
      <Items
        of={props}
        items={props.config.starboards}
        name={(s) => <>{emoji(s.emoji)} {s.mode === 'board' ? `Top ${s.size}` : 'Log'} <OffBadge on={s.enabled} /></>}
        describe={(s) => `${s.threshold} or more reactions, in ${channelName(props.channels, s.channelId)}`}
        Form={StarboardForm}
        add="New starboard"
        empty="There are no starboards yet."
        remove={removeStarboard}
      />
    </div>
  )
}
