'use client'

import { Checkbox, Input } from '@tutla/design'
import { textMessage } from '@/lib/messages/message-spec'
import { Duration, FromSaved, labelOf, OffBadge, SaveRow, spell, useDraft } from '@/website/dashboard/fields'
import { Items } from '@/website/dashboard/items'
import { MessageEditor } from '@/website/dashboard/message-editor'
import { type FeatureProps, type FormProps, Intro } from '@/website/dashboard/tab'
import { columns, Pick, row, stack, useAction } from '@/website/dashboard/ui'
import { removeAutoMessage, updateAutoMessage } from './actions'
import type { AutoMessageConfig } from './types'

const NEW_MESSAGE: AutoMessageConfig = { id: 0, name: '', enabled: true, channelId: '', message: textMessage(''), minutes: 60, replace: false, skipQuiet: true }

function AutoMessageForm({ item, close, serverId, channels, embeds, values }: FormProps<AutoMessageConfig>) {
  const { pending, result, run, clear } = useAction()
  const [value, set] = useDraft(item ?? NEW_MESSAGE, clear)
  return (
    <div style={stack}>
      <div style={columns()}>
        <Input label="Name" placeholder="Reminder of the rules" value={value.name} maxLength={60} disabled={pending} onChange={(e) => set({ name: e.target.value })} />
        <Pick label="Channel" value={value.channelId} options={channels} none="Choose a channel" disabled={pending} onChange={(channelId) => set({ channelId })} />
        <Duration label="Send every" hint="From 5 minutes to 30 days." base="minute" units={['minute', 'hour', 'day']} value={value.minutes} disabled={pending} onChange={(minutes) => set({ minutes })} />
      </div>
      <div style={{ ...row, gap: 24 }}>
        <Checkbox label="On" checked={value.enabled} disabled={pending} onChange={(e) => set({ enabled: e.target.checked })} />
        <Checkbox label="Delete the previous one" checked={value.replace} disabled={pending} onChange={(e) => set({ replace: e.target.checked })} />
        <Checkbox label="Skip it when nobody wrote anything since" checked={value.skipQuiet} disabled={pending} onChange={(e) => set({ skipQuiet: e.target.checked })} />
      </div>
      <FromSaved embeds={embeds} disabled={pending} onPick={(message) => set({ message })} />
      <MessageEditor context="panel" values={values} value={value.message} disabled={pending} onChange={(message) => set({ message })} />
      <SaveRow label={item ? 'Save auto message' : 'Add auto message'} pending={pending} result={result} save={() => run(() => updateAutoMessage(serverId, item?.id ?? null, value), item ? undefined : close)} onCancel={item ? undefined : close} />
    </div>
  )
}

export function AutoMessages(props: FeatureProps) {
  return (
    <div style={stack}>
      <Intro>Posts a message again and again. The first one comes after the time you choose.</Intro>
      <Items
        items={props.config.autoMessages}
        name={(m) => <>{m.name} <OffBadge on={m.enabled} /></>}
        describe={(m) => `Every ${spell(m.minutes, 'minute')} in ${labelOf(props.channels, m.channelId, 'a deleted channel')}`}
        form={(item, close) => <AutoMessageForm {...props} item={item} close={close} />}
        add="New auto message"
        empty="There are no auto messages yet."
        remove={(id) => removeAutoMessage(props.serverId, id)}
      />
    </div>
  )
}
