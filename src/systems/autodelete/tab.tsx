'use client'

import { Checkbox, Input } from '@tutla/design'
import { textMessage } from '@/lib/messages/message-spec'
import { Duration, labelOf, OffBadge, RegexField, SaveRow, spell, useDraft, Words } from '@/website/dashboard/fields'
import { Items } from '@/website/dashboard/items'
import { MessageEditor } from '@/website/dashboard/message-editor'
import { type FeatureProps, type FormProps, Intro } from '@/website/dashboard/tab'
import { columns, PickMany, row, stack, title, useAction } from '@/website/dashboard/ui'
import { removeAutoDelete, updateAutoDelete } from './actions'
import type { AutoDeleteRule } from './types'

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
