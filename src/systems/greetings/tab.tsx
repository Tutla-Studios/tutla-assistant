'use client'

import { Button, Checkbox, Panel } from '@tutla/design'
import { useState } from 'react'
import { textMessage } from '@/lib/messages/message-spec'
import { MessageEditor } from '@/website/dashboard/message-editor'
import { type FeatureProps, Intro } from '@/website/dashboard/tab'
import { columns, Pick, row, stack, Status, title, useAction } from '@/website/dashboard/ui'
import { updateGreeting } from './actions'
import type { GreetingConfig, GreetingKind } from './types'

function Greeting({ kind, serverId, config, channels, defaults, values }: FeatureProps & { kind: GreetingKind }) {
  const saved = config.greetings[kind]
  const [value, setValue] = useState<GreetingConfig>(saved ?? { enabled: false, channelId: null, message: defaults.greetings[kind], dm: null, bots: false })
  const { pending, result, run, clear } = useAction()
  const set = (change: Partial<GreetingConfig>) => {
    clear()
    setValue({ ...value, ...change })
  }
  const welcome = kind === 'welcome'

  return (
    <Panel style={stack}>
      <h3 style={title}>{welcome ? 'Welcome' : 'Leave'}</h3>
      <div style={{ ...row, gap: 24 }}>
        <Checkbox label="On" checked={value.enabled} disabled={pending} onChange={(e) => set({ enabled: e.target.checked })} />
        <Checkbox label="Also for bots" checked={value.bots} disabled={pending} onChange={(e) => set({ bots: e.target.checked })} />
      </div>
      <div style={columns()}>
        <Pick label="Channel" value={value.channelId ?? ''} options={channels} disabled={pending} none={welcome ? "Don't post a message" : 'Not set'} onChange={(id) => set({ channelId: id || null })} />
      </div>
      <MessageEditor context={kind} values={values} value={value.message} disabled={pending} onChange={(message) => set({ message })} />
      {welcome && (
        <>
          <Checkbox label="Also send new members a direct message" checked={!!value.dm} disabled={pending} onChange={(e) => set({ dm: e.target.checked ? (saved?.dm ?? textMessage('Welcome to **${server.name}**, ${user.name}!')) : null })} />
          {value.dm && <MessageEditor label="Direct message" context={kind} values={values} value={value.dm} disabled={pending} onChange={(dm) => set({ dm })} />}
        </>
      )}
      <div style={row}>
        <Button size="sm" disabled={pending} onClick={() => run(() => updateGreeting(serverId, kind, value))}>{pending ? 'Saving…' : `Save ${kind}`}</Button>
        <Status result={result} />
      </div>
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
