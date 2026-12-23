'use client'

import { Checkbox, Input } from '@tutla/design'
import { textMessage } from '@/lib/messages/message-spec'
import { Duration, OffBadge, SaveRow, spell, PanelMessage, channelName } from '@/website/dashboard/fields'
import { Items } from '@/website/dashboard/items'
import { type FeatureProps, type FormProps, Intro } from '@/website/dashboard/tab'
import { columns, Pick, stack, checks } from '@/website/dashboard/ui'
import { removeAutoMessage, updateAutoMessage } from './actions'
import type { AutoMessageConfig } from './types'
import { useItemForm } from '@/website/dashboard/form'

const NEW_MESSAGE: AutoMessageConfig = { id: 0, name: '', enabled: true, channelId: '', message: textMessage(''), minutes: 60, replace: false, skipQuiet: true }

function AutoMessageForm(props: FormProps<AutoMessageConfig>) {
  const { item, channels, embeds, values } = props
  const form = useItemForm(props, NEW_MESSAGE, updateAutoMessage)
  return (
    <div style={stack}>
      <div style={columns()}>
        <Input label="Name" placeholder="Reminder of the rules" {...form.text('name')} maxLength={60} />
        <Pick label="Channel" {...form.bind('channelId')} options={channels} none="Choose a channel" />
        <Duration label="Send every" hint="From 5 minutes to 30 days." base="minute" units={['minute', 'hour', 'day']} {...form.bind('minutes')} />
      </div>
      <div style={checks}>
        <Checkbox label="On" {...form.check('enabled')} />
        <Checkbox label="Delete the previous one" {...form.check('replace')} />
        <Checkbox label="Skip it when nobody wrote anything since" {...form.check('skipQuiet')} />
      </div>
      <PanelMessage embeds={embeds} values={values} {...form.bind('message')} />
      <SaveRow label={item ? 'Save auto message' : 'Add auto message'} form={form} />
    </div>
  )
}

export function AutoMessages(props: FeatureProps) {
  return (
    <div style={stack}>
      <Intro>Posts a message again and again. The first one comes after the time you choose.</Intro>
      <Items
        of={props}
        items={props.config.autoMessages}
        name={(m) => <>{m.name} <OffBadge on={m.enabled} /></>}
        describe={(m) => `Every ${spell(m.minutes, 'minute')} in ${channelName(props.channels, m.channelId)}`}
        Form={AutoMessageForm}
        add="New auto message"
        empty="There are no auto messages yet."
        remove={removeAutoMessage}
      />
    </div>
  )
}
