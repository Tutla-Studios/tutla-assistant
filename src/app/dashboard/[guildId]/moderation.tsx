'use client'

import { Checkbox, Input, Panel, Select } from '@tutla/design'
import { signCount, type AutoBanConfig, type AutoDeleteRule, type AutoMessageConfig } from '@/lib/features'
import { textMessage } from '@/lib/message-spec'
import { removeAutoDelete, removeAutoMessage, updateAutoBan, updateAutoDelete, updateAutoMessage } from '../actions'
import { Intro, Items, type FeatureProps } from './features'
import { Duration, FromSaved, labelOf, OffBadge, RegexField, SaveRow, spell, useDraft, Words } from './fields'
import { MessageEditor } from './message-editor'
import { columns, Pick, PickMany, row, stack, title, useAction } from './ui'

type FormProps<T> = FeatureProps & { item: T | null; close: () => void }

// ── auto delete ──────────────────────────────────────────────────────────────

const NEW_RULE: AutoDeleteRule = { id: 0, name: '', enabled: true, channelIds: [], swears: false, nonAscii: false, words: [], regex: null, delay: 0, warning: null }

function RuleForm({ item, close, serverId, allChannels, premium, values }: FormProps<AutoDeleteRule>) {
  const { pending, result, run, clear } = useAction()
  const [rule, set] = useDraft(item ?? NEW_RULE, clear)
  return (
    <div style={stack}>
      <div style={columns()}>
        <Input label="Name" placeholder="No swearing" value={rule.name} maxLength={60} disabled={pending} onChange={(e) => set({ name: e.target.value })} />
        <PickMany label="Only in these channels" hint="Empty means everywhere." values={rule.channelIds} options={allChannels} disabled={pending} onChange={(channelIds) => set({ channelIds })} />
        <Duration label="Delete after" hint="0 deletes right away." base="second" units={['second', 'minute', 'hour', 'day']} value={rule.delay} disabled={pending} onChange={(delay) => set({ delay })} />
      </div>
      <h4 style={title}>Filters</h4>
      <Intro>A message is deleted when any of these fits. Without a filter, every message in the chosen channels is deleted.</Intro>
      <div style={{ ...row, gap: 24 }}>
        <Checkbox label="Swear words" hint="A list of common ones, also when letters are swapped for numbers." checked={rule.swears} disabled={pending} onChange={(e) => set({ swears: e.target.checked })} />
        <Checkbox label="Non-ASCII characters" hint="Other alphabets and odd symbols. Emojis are fine." checked={rule.nonAscii} disabled={pending} onChange={(e) => set({ nonAscii: e.target.checked })} />
      </div>
      <div style={columns()}>
        <Words label="Words or phrases" hint="With commas between them. Only whole words count." values={rule.words} disabled={pending} onChange={(words) => set({ words })} />
        <RegexField value={rule.regex} premium={premium} disabled={pending} hint="Ignores capital letters, unless you write it as /regex/." onChange={(regex) => set({ regex })} />
      </div>
      <Checkbox label="Tell the member why" hint="Posts a message that goes away after a few seconds." checked={!!rule.warning} disabled={pending} onChange={(e) => set({ warning: e.target.checked ? (item?.warning ?? textMessage('${user.mention}, that isn\'t allowed here.')) : null })} />
      {rule.warning && <MessageEditor context="autoDelete" values={{ ...values, rule: rule.name || 'No swearing' }} value={rule.warning} disabled={pending} onChange={(warning) => set({ warning })} />}
      <Checkbox label="On" checked={rule.enabled} disabled={pending} onChange={(e) => set({ enabled: e.target.checked })} />
      <SaveRow label={item ? 'Save rule' : 'Add rule'} pending={pending} result={result} save={() => run(() => updateAutoDelete(serverId, item?.id ?? null, rule), item ? undefined : close)} onCancel={item ? undefined : close} />
    </div>
  )
}

export function AutoDelete(props: FeatureProps) {
  const filters = (r: AutoDeleteRule) => [r.swears && 'swear words', r.nonAscii && 'non-ASCII characters', r.words.length > 0 && `${r.words.length} ${r.words.length === 1 ? 'word' : 'words'}`, r.regex && 'a regex'].filter(Boolean).join(', ') || 'everything'
  return (
    <div style={stack}>
      <Intro>Deletes messages by itself. Messages from bots, moderators and admins are left alone.</Intro>
      <Items
        items={props.config.autoDelete}
        name={(r) => <>{r.name} <OffBadge on={r.enabled} /></>}
        describe={(r) => `Deletes ${filters(r)} in ${r.channelIds.length ? r.channelIds.map((id) => labelOf(props.allChannels, id, 'a deleted channel')).join(', ') : 'every channel'}${r.delay ? `, after ${spell(r.delay, 'second')}` : ''}`}
        form={(item, close) => <RuleForm {...props} item={item} close={close} />}
        add="New rule"
        empty="There are no rules yet."
        remove={(id) => removeAutoDelete(props.serverId, id)}
      />
    </div>
  )
}

// ── autoban ──────────────────────────────────────────────────────────────────

export function AutoBan({ serverId, config, channels, premium }: FeatureProps) {
  const { pending, result, run, clear } = useAction()
  const [value, set] = useDraft<AutoBanConfig>(config.autoBan, clear)
  const signs = signCount(value)
  return (
    <div style={stack}>
      <Intro>Looks at every account that joins, and removes the ones that look like spam. Bots are left alone, because only admins can add them.</Intro>
      <Panel style={stack}>
        <Checkbox label="On" checked={value.enabled} disabled={pending} onChange={(e) => set({ enabled: e.target.checked })} />
        <h3 style={title}>Signs of spam</h3>
        <div style={columns()}>
          <Input label="Account is younger than (days)" hint="0 doesn't look at this." type="number" min={0} max={365} value={value.minAgeDays} disabled={pending} onChange={(e) => set({ minAgeDays: Number(e.target.value) })} />
          <Words label="Name contains" hint="With commas between them. Counts as one sign." values={value.words} disabled={pending} onChange={(words) => set({ words })} />
          <RegexField value={value.regex} premium={premium} disabled={pending} hint="For names. Counts as the same sign as the words." onChange={(regex) => set({ regex })} />
        </div>
        <div style={{ ...row, gap: 24 }}>
          <Checkbox label="No avatar" checked={value.noAvatar} disabled={pending} onChange={(e) => set({ noAvatar: e.target.checked })} />
          <Checkbox label="Username looks random" hint="Ends in 4 or more digits, or has 6 consonants in a row." checked={value.randomName} disabled={pending} onChange={(e) => set({ randomName: e.target.checked })} />
        </div>
        <h3 style={title}>What happens</h3>
        <div style={columns()}>
          <Select
            label="Signs an account needs"
            value={String(value.needed)}
            disabled={pending}
            options={Array.from({ length: Math.max(signs, value.needed, 1) }, (_, i) => ({ value: String(i + 1), label: `${i + 1} of ${signs}` }))}
            onChange={(e) => set({ needed: Number(e.target.value) })}
          />
          <Select
            label="Then"
            value={value.action}
            disabled={pending}
            options={[{ value: 'ban', label: 'Ban them' }, { value: 'kick', label: 'Kick them' }, { value: 'timeout', label: 'Time them out for a day' }]}
            onChange={(e) => set({ action: e.target.value as AutoBanConfig['action'] })}
          />
          <Pick label="Report to" value={value.channelId ?? ''} options={channels} none="Nowhere" disabled={pending} onChange={(id) => set({ channelId: id || null })} />
        </div>
        <SaveRow label="Save autoban" pending={pending} result={result} save={() => run(() => updateAutoBan(serverId, value))} />
      </Panel>
    </div>
  )
}

// ── auto messages ────────────────────────────────────────────────────────────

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
