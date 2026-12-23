'use client'

import { Checkbox, Input, Select } from '@tutla/design'
import { textMessage } from '@/lib/messages/message-spec'
import { Items } from '@/website/dashboard/items'
import { MessageEditor } from '@/website/dashboard/message-editor'
import { type FeatureProps, type FormProps, Intro } from '@/website/dashboard/tab'
import { columns, type Option, PickMany, stack, checks } from '@/website/dashboard/ui'
import { removeAutoResponse, updateAutoResponse } from './actions'
import type { AutoResponseConfig } from './types'
import { useItemForm } from '@/website/dashboard/form'
import { SaveRow, OffBadge } from '@/website/dashboard/fields'

const MATCHES: Option[] = [
  { value: 'contains', label: 'Anywhere in the message' },
  { value: 'word', label: 'As a whole word' },
  { value: 'starts', label: 'At the start of the message' },
  { value: 'exact', label: 'The whole message' },
  { value: 'regex', label: 'Regex' },
]

function ResponseForm(props: FormProps<AutoResponseConfig>) {
  const { item, allChannels, values } = props
  const form = useItemForm<AutoResponseConfig>(props, { id: 0, trigger: '', match: 'contains', message: textMessage(''), reply: true, deleteTrigger: false, cooldown: 0, channelIds: [], enabled: true }, updateAutoResponse)
  const { value, pending } = form
  const regex = value.match === 'regex'
  return (
    <div style={stack}>
      <div style={columns()}>
        <Input
          label={regex ? 'Regex' : 'Trigger'}
          placeholder={regex ? 'order #?(\\d+)' : 'hello'}
          hint={regex ? 'Ignores capital letters, unless you write it as /regex/. What is in ( ) becomes ${match.1}, ${match.2} and so on. Lookaheads and backreferences don\'t work.' : null}
          {...form.text('trigger')}
          maxLength={500}
        />
        <Select label="How it matches" {...form.choose('match')} options={MATCHES} />
        <Input label="Cooldown in seconds" hint="Per channel. 0 for none." type="number" min={0} max={86400} {...form.number('cooldown')} />
        <PickMany label="Only in these channels" hint="Empty means everywhere." {...form.bind('channelIds')} options={allChannels} />
      </div>
      <div style={checks}>
        <Checkbox label="On" {...form.check('enabled')} />
        <Checkbox label="Answer as a reply" {...form.check('reply')} disabled={pending || value.deleteTrigger} />
        <Checkbox label="Delete the message that set it off" {...form.check('deleteTrigger')} />
      </div>
      <MessageEditor label="Answer" context="autoresponder" values={values} {...form.bind('message')} />
      <SaveRow label={item ? 'Save auto response' : 'Add auto response'} form={form} />
    </div>
  )
}

export function Autoresponder(props: FeatureProps) {
  return (
    <div style={stack}>
      <Intro>Tutla Assistant answers messages that have a trigger in them, or that match a regex. When several fit, the most exact one answers. Capital letters don&apos;t matter.</Intro>
      <Items
        of={props}
        items={props.config.autoResponses}
        name={(r) => <>{r.trigger} <OffBadge on={r.enabled} /></>}
        describe={(r) => MATCHES.find((m) => m.value === r.match)?.label}
        Form={ResponseForm}
        add="New auto response"
        empty="There are no auto responses yet."
        remove={removeAutoResponse}
      />
    </div>
  )
}
