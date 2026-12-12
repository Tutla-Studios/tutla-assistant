'use client'

import { useState, type ReactNode } from 'react'
import { Badge, Button, Checkbox, EmptyState, Input, Panel, Select, Textarea } from '@tutla/design'
import type { AutoResponseConfig, GreetingConfig, GreetingKind, LoggingConfig, ServerConfig, StarboardConfig } from '@/bot/server/config'
import { eventSetting, LOG_EVENTS, LOG_GROUPS } from '@/bot/logging/events'
import type { GiveawayEntryView, LeaderboardEntry, SubmissionEntry } from '@/lib/features'
import { embedMessage, textMessage, type MessageSpec } from '@/lib/message-spec'
import { render, sampleValues, templateError } from '@/lib/template'
import { postEmbed, removeAutoResponse, removeEmbed, removeStarboard, updateAutoResponse, updateEmbed, updateGreeting, updateLogging, updateStarboard } from '../actions'
import { MessageEditor, WithVariables } from './message-editor'
import { columns, Pick, PickMany, row, stack, Status, text, title, useAction, type Option } from './ui'

export interface FeatureProps {
  serverId: string
  config: ServerConfig
  embeds: { id: number; name: string; message: MessageSpec }[]
  /** Channels the bot can post in, all channels and categories, and roles it can give. */
  channels: Option[]
  allChannels: Option[]
  roles: Option[]
  emojis: Option[]
  categories: Option[]
  /** Every role, also the ones the bot can't give. */
  allRoles: Option[]
  submissions: SubmissionEntry[]
  giveaways: GiveawayEntryView[]
  leaderboard: { rows: LeaderboardEntry[]; total: number }
  premium: boolean
  /** Can manage the Discord server, instead of only being on its team. */
  admin: boolean
  viewerDiscordId: string | null
  defaults: {
    greetings: Record<GreetingKind, MessageSpec>
    starboards: Record<'board' | 'log', MessageSpec>
    entry: string
  }
  /** What some variables really are in this server, for previews. */
  values: Record<string, string>
}

export const Intro = ({ children }: { children: ReactNode }) => <p style={{ ...text, maxWidth: '75ch' }}>{children}</p>

// ── logging ──────────────────────────────────────────────────────────────────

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

// ── welcome and leave ────────────────────────────────────────────────────────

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

// ── lists of things that open into a form ────────────────────────────────────

export function Items<T extends { id: number }>({ items, name, describe, form, add, empty, remove }: {
  items: T[]
  name: (item: T) => ReactNode
  describe: (item: T) => ReactNode
  form: (item: T | null, close: () => void) => ReactNode
  add: string
  empty: string
  remove: (id: number) => ReturnType<typeof removeStarboard>
}) {
  const [open, setOpen] = useState<number | 'new' | null>(null)
  const [sure, setSure] = useState<number | null>(null)
  const { pending, result, run } = useAction()
  const close = () => setOpen(null)
  return (
    <>
      {open === 'new' ? <Panel>{form(null, close)}</Panel> : <div><Button size="sm" onClick={() => setOpen('new')}>{add}</Button></div>}
      {items.length === 0 && open !== 'new' && <EmptyState>{empty}</EmptyState>}
      {items.map((item) => (
        <Panel key={item.id} style={stack}>
          <div style={row}>
            <div style={{ flex: 1, minWidth: 180 }}>
              <div style={{ ...title, fontSize: '0.86rem', overflowWrap: 'anywhere' }}>{name(item)}</div>
              <div style={{ ...text, fontSize: '0.74rem', overflowWrap: 'anywhere' }}>{describe(item)}</div>
            </div>
            <Button size="sm" variant="ghost" aria-expanded={open === item.id} onClick={() => setOpen(open === item.id ? null : item.id)}>{open === item.id ? 'Close' : 'Edit'}</Button>
            <Button
              size="sm"
              variant="danger"
              disabled={pending}
              onBlur={() => setSure(null)}
              onClick={() => (sure === item.id ? run(() => remove(item.id)) : setSure(item.id))}
            >
              {sure === item.id ? 'Really delete?' : 'Delete'}
            </Button>
          </div>
          {open === item.id && form(item, close)}
        </Panel>
      ))}
      {result && !result.ok && <Status result={result} />}
    </>
  )
}

// ── starboards ───────────────────────────────────────────────────────────────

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

// ── autoresponder ────────────────────────────────────────────────────────────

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

// ── embeds ───────────────────────────────────────────────────────────────────

function EmbedForm({ item, close, serverId, channels, values }: FeatureProps & { item: FeatureProps['embeds'][number] | null; close: () => void }) {
  const [name, setName] = useState(item?.name ?? '')
  const [message, setMessage] = useState(item?.message ?? embedMessage({ title: 'New embed', description: 'Write something here.' }))
  const [channel, setChannel] = useState('')
  const saving = useAction()
  const sending = useAction()
  const pending = saving.pending || sending.pending
  const renamed = !!item && name.trim() !== item.name
  return (
    <div style={stack}>
      <MessageEditor
        context="embed"
        values={values}
        value={message}
        disabled={pending}
        onChange={(m) => {
          saving.clear()
          sending.clear()
          setMessage(m)
        }}
      />
      <div style={columns(280)}>
        <div style={stack}>
          <Pick label="Send to" value={channel} options={channels} disabled={pending} none="Choose a channel" onChange={setChannel} />
          <div style={row}>
            <Button size="sm" disabled={pending || !channel} onClick={() => sending.run(() => postEmbed(serverId, channel, message))}>{sending.pending ? 'Sending…' : 'Send'}</Button>
            <Status
              result={sending.result}
              done={<>Sent{sending.result?.ok && sending.result.url && <>. <a href={sending.result.url} target="_blank" rel="noreferrer" style={{ color: 'inherit' }}>Open it</a></>}</>}
            />
          </div>
        </div>
        <div style={stack}>
          <Input label="Name" hint={renamed ? 'With another name, it is saved as a copy.' : 'To find it again.'} value={name} maxLength={60} disabled={pending} onChange={(e) => setName(e.target.value)} />
          <div style={row}>
            <Button size="sm" disabled={pending || !name.trim()} onClick={() => saving.run(() => updateEmbed(serverId, name, message), item ? undefined : close)}>{saving.pending ? 'Saving…' : 'Save'}</Button>
            {!item && <Button size="sm" variant="ghost" disabled={pending} onClick={close}>Cancel</Button>}
            <Status result={saving.result} />
          </div>
        </div>
      </div>
    </div>
  )
}

export function Embeds(props: FeatureProps) {
  return (
    <div style={stack}>
      <Intro>Make a message with an embed, and send it as Tutla Assistant. Saved ones can also be sent in Discord with <code>/embed send</code>.</Intro>
      <Items
        items={props.embeds}
        name={(e) => e.name}
        describe={(e) => (e.message.embed?.title || e.message.content || e.message.embed?.description || '').slice(0, 100)}
        form={(item, close) => <EmbedForm {...props} item={item} close={close} />}
        add="New embed"
        empty="There are no saved embeds yet."
        remove={(id) => removeEmbed(props.serverId, id)}
      />
    </div>
  )
}
