'use client'

import { Badge, Button, Checkbox, Input, Select } from '@tutla/design'
import { useState } from 'react'
import { textMessage } from '@/lib/messages/message-spec'
import { Items } from '@/website/dashboard/items'
import { MessageEditor } from '@/website/dashboard/message-editor'
import { type FeatureProps, Intro } from '@/website/dashboard/tab'
import { columns, type Option, PickMany, row, stack, Status, useAction } from '@/website/dashboard/ui'
import { removeAutoResponse, updateAutoResponse } from './actions'
import type { AutoResponseConfig } from './types'

const MATCHES: Option[] = [
  { value: 'contains', label: 'Anywhere in the message' },
  { value: 'word', label: 'As a whole word' },
  { value: 'starts', label: 'At the start of the message' },
  { value: 'exact', label: 'The whole message' },
  { value: 'regex', label: 'Regex' },
]

function ResponseForm({ item, close, serverId, allChannels, values }: FeatureProps & { item: AutoResponseConfig | null; close: () => void }) {
  const [value, setValue] = useState<AutoResponseConfig>(item ?? { id: 0, trigger: '', match: 'contains', message: textMessage(''), reply: true, deleteTrigger: false, cooldown: 0, channelIds: [], enabled: true })
  const { pending, result, run, clear } = useAction()
  const set = (change: Partial<AutoResponseConfig>) => {
    clear()
    setValue({ ...value, ...change })
  }
  const regex = value.match === 'regex'
  return (
    <div style={stack}>
      <div style={columns()}>
        <Input
          label={regex ? 'Regex' : 'Trigger'}
          placeholder={regex ? 'order #?(\\d+)' : 'hello'}
          hint={regex ? 'Ignores capital letters, unless you write it as /regex/. What is in ( ) becomes ${match.1}, ${match.2} and so on. Lookaheads and backreferences don\'t work.' : null}
          value={value.trigger}
          maxLength={500}
          disabled={pending}
          onChange={(e) => set({ trigger: e.target.value })}
        />
        <Select label="How it matches" value={value.match} options={MATCHES} disabled={pending} onChange={(e) => set({ match: e.target.value as AutoResponseConfig['match'] })} />
        <Input label="Cooldown in seconds" hint="Per channel. 0 for none." type="number" min={0} max={86400} value={value.cooldown} disabled={pending} onChange={(e) => set({ cooldown: Number(e.target.value) })} />
        <PickMany label="Only in these channels" hint="Empty means everywhere." values={value.channelIds} options={allChannels} disabled={pending} onChange={(channelIds) => set({ channelIds })} />
      </div>
      <div style={{ ...row, gap: 24 }}>
        <Checkbox label="On" checked={value.enabled} disabled={pending} onChange={(e) => set({ enabled: e.target.checked })} />
        <Checkbox label="Answer as a reply" checked={value.reply} disabled={pending || value.deleteTrigger} onChange={(e) => set({ reply: e.target.checked })} />
        <Checkbox label="Delete the message that set it off" checked={value.deleteTrigger} disabled={pending} onChange={(e) => set({ deleteTrigger: e.target.checked })} />
      </div>
      <MessageEditor label="Answer" context="autoresponder" values={values} value={value.message} disabled={pending} onChange={(message) => set({ message })} />
      <div style={row}>
        <Button size="sm" disabled={pending} onClick={() => run(() => updateAutoResponse(serverId, item?.id ?? null, value), item ? undefined : close)}>{pending ? 'Saving…' : item ? 'Save auto response' : 'Add auto response'}</Button>
        {!item && <Button size="sm" variant="ghost" disabled={pending} onClick={close}>Cancel</Button>}
        <Status result={result} />
      </div>
    </div>
  )
}

export function Autoresponder(props: FeatureProps) {
  return (
    <div style={stack}>
      <Intro>Tutla Assistant answers messages that have a trigger in them, or that match a regex. When several fit, the most exact one answers. Capital letters don&apos;t matter.</Intro>
      <Items
        items={props.config.autoResponses}
        name={(r) => <>{r.trigger} {!r.enabled && <Badge variant="outline">Off</Badge>}</>}
        describe={(r) => MATCHES.find((m) => m.value === r.match)?.label}
        form={(item, close) => <ResponseForm {...props} item={item} close={close} />}
        add="New auto response"
        empty="There are no auto responses yet."
        remove={(id) => removeAutoResponse(props.serverId, id)}
      />
    </div>
  )
}
