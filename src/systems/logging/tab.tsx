'use client'

import { Button, Checkbox, Panel, Select } from '@tutla/design'
import { useState } from 'react'
import { type FeatureProps, Intro } from '@/website/dashboard/tab'
import { columns, Pick, PickMany, row, stack, Status, title, useAction } from '@/website/dashboard/ui'
import { updateLogging } from './actions'
import { eventSetting, LOG_EVENTS, LOG_GROUPS } from './events'
import type { LoggingConfig } from './types'

export function Logging({ serverId, config, channels, allChannels }: FeatureProps) {
  const [value, setValue] = useState<LoggingConfig>(config.logging)
  const { pending, result, run, clear } = useAction()
  const set = (change: Partial<LoggingConfig>) => {
    clear()
    setValue({ ...value, ...change })
  }
  const setEvents = (keys: string[], setting: string) => set({ events: { ...value.events, ...Object.fromEntries(keys.map((k) => [k, setting])) } })
  const save = (
    <div style={row}>
      <Button size="sm" disabled={pending} onClick={() => run(() => updateLogging(serverId, value))}>{pending ? 'Saving…' : 'Save logging'}</Button>
      <Status result={result} />
    </div>
  )

  return (
    <div style={stack}>
      <Intro>
        Posts what happens in the server, with who it was about and who did it. Everything goes to the default channel, unless an event
        has a channel of its own. Tutla Assistant needs the View Audit Log permission to say who did something.
      </Intro>
      <Panel style={stack}>
        <div style={columns()}>
          <Pick label="Default log channel" value={value.channelId ?? ''} options={channels} disabled={pending} none="None" onChange={(id) => set({ channelId: id || null })} />
          <PickMany label="Ignored channels" hint="Messages, threads and voice activity in these aren't logged." values={value.ignoredChannels} options={allChannels} disabled={pending} onChange={(ignoredChannels) => set({ ignoredChannels })} />
        </div>
        <Checkbox label="Large avatars" hint="Show the member's avatar as a big image under the entry, instead of in the corner." checked={value.largeAvatars} disabled={pending} onChange={(e) => set({ largeAvatars: e.target.checked })} />
        {save}
      </Panel>
      {LOG_GROUPS.map((group) => {
        const events = LOG_EVENTS.filter((e) => e.group === group)
        const keys = events.map((e) => e.key)
        return (
          <Panel key={group} style={stack}>
            <div style={{ ...row, justifyContent: 'space-between' }}>
              <h3 style={title}>{group}</h3>
              <div style={{ ...row, gap: 6 }}>
                <Button size="sm" variant="ghost" disabled={pending} aria-label={`Turn on all of ${group}`} onClick={() => setEvents(keys, 'on')}>All on</Button>
                <Button size="sm" variant="ghost" disabled={pending} aria-label={`Turn off all of ${group}`} onClick={() => setEvents(keys, 'off')}>All off</Button>
              </div>
            </div>
            <div style={columns(260)}>
              {events.map((event) => {
                const setting = eventSetting(event, value.events)
                const gone = setting !== 'on' && setting !== 'off' && !channels.some((c) => c.value === setting)
                return (
                  <Select
                    key={event.key}
                    label={event.label}
                    value={setting}
                    disabled={pending}
                    options={[{ value: 'on', label: 'On, in the default channel' }, { value: 'off', label: 'Off' }, ...(gone ? [{ value: setting, label: 'Deleted channel' }] : []), ...channels]}
                    onChange={(e) => setEvents([event.key], e.target.value)}
                  />
                )
              })}
            </div>
          </Panel>
        )
      })}
      {save}
    </div>
  )
}
