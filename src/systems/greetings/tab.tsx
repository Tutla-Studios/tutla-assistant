'use client'

import { Checkbox, Panel } from '@tutla/design'
import { textMessage } from '@/lib/messages/message-spec'
import { MessageEditor } from '@/website/dashboard/message-editor'
import { type FeatureProps, Intro } from '@/website/dashboard/tab'
import { columns, Pick, stack, title, checks } from '@/website/dashboard/ui'
import { updateGreeting } from './actions'
import type { GreetingConfig, GreetingKind } from './types'
import { useForm } from '@/website/dashboard/form'
import { SaveRow } from '@/website/dashboard/fields'

function Greeting({ kind, serverId, config, channels, defaults, values }: FeatureProps & { kind: GreetingKind }) {
  const saved = config.greetings[kind]
  const form = useForm<GreetingConfig>(saved ?? { enabled: false, channelId: null, message: defaults.greetings[kind], dm: null, bots: false }, (value) => updateGreeting(serverId, kind, value))
  const { value, set, pending } = form
  const welcome = kind === 'welcome'

  return (
    <Panel style={stack}>
      <h3 style={title}>{welcome ? 'Welcome' : 'Leave'}</h3>
      <div style={checks}>
        <Checkbox label="On" {...form.check('enabled')} />
        <Checkbox label="Also for bots" {...form.check('bots')} />
      </div>
      <div style={columns()}>
        <Pick label="Channel" {...form.pick('channelId')} options={channels} none={welcome ? "Don't post a message" : 'Not set'} />
      </div>
      <MessageEditor context={kind} values={values} {...form.bind('message')} />
      {welcome && (
        <>
          <Checkbox label="Also send new members a direct message" checked={!!value.dm} disabled={pending} onChange={(e) => set({ dm: e.target.checked ? (saved?.dm ?? textMessage('Welcome to **${server.name}**, ${user.name}!')) : null })} />
          {value.dm && <MessageEditor label="Direct message" context={kind} values={values} {...form.bind('dm')} value={value.dm} />}
        </>
      )}
      <SaveRow label={`Save ${kind}`} form={form} />
    </Panel>
  )
}

export function Greetings(props: FeatureProps) {
  return (
    <div style={stack}>
      <Intro>Posted when someone joins or leaves. Try them in Discord with <code>/greeting test</code>. Roles for new members are under Autoroles.</Intro>
      <Greeting kind="welcome" {...props} />
      <Greeting kind="leave" {...props} />
    </div>
  )
}
