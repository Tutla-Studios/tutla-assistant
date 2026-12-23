'use client'

import { Checkbox, Input } from '@tutla/design'
import { textMessage } from '@/lib/messages/message-spec'
import { Duration, OffBadge, RegexField, SaveRow, spell, Words, plural, channelName } from '@/website/dashboard/fields'
import { Items } from '@/website/dashboard/items'
import { MessageEditor } from '@/website/dashboard/message-editor'
import { type FeatureProps, type FormProps, Intro } from '@/website/dashboard/tab'
import { columns, PickMany, stack, title, checks } from '@/website/dashboard/ui'
import { removeAutoDelete, updateAutoDelete } from './actions'
import type { AutoDeleteRule } from './types'
import { useItemForm } from '@/website/dashboard/form'

const NEW_RULE: AutoDeleteRule = { id: 0, name: '', enabled: true, channelIds: [], swears: false, nonAscii: false, words: [], regex: null, delay: 0, warning: null }

function RuleForm(props: FormProps<AutoDeleteRule>) {
  const { item, allChannels, premium, values } = props
  const form = useItemForm(props, NEW_RULE, updateAutoDelete)
  const { value: rule, set, pending } = form
  return (
    <div style={stack}>
      <div style={columns()}>
        <Input label="Name" placeholder="No swearing" {...form.text('name')} maxLength={60} />
        <PickMany label="Only in these channels" hint="Empty means everywhere." {...form.bind('channelIds')} options={allChannels} />
        <Duration label="Delete after" hint="0 deletes right away." base="second" units={['second', 'minute', 'hour', 'day']} {...form.bind('delay')} />
      </div>
      <h4 style={title}>Filters</h4>
      <Intro>A message is deleted when any of these fits. Without a filter, every message in the chosen channels is deleted.</Intro>
      <div style={checks}>
        <Checkbox label="Swear words" hint="A list of common ones, also when letters are swapped for numbers." {...form.check('swears')} />
        <Checkbox label="Non-ASCII characters" hint="Other alphabets and odd symbols. Emojis are fine." {...form.check('nonAscii')} />
      </div>
      <div style={columns()}>
        <Words label="Words or phrases" hint="With commas between them. Only whole words count." {...form.bind('words')} />
        <RegexField {...form.bind('regex')} premium={premium} hint="Ignores capital letters, unless you write it as /regex/." />
      </div>
      <Checkbox label="Tell the member why" hint="Posts a message that goes away after a few seconds." checked={!!rule.warning} disabled={pending} onChange={(e) => set({ warning: e.target.checked ? (item?.warning ?? textMessage('${user.mention}, that isn\'t allowed here.')) : null })} />
      {rule.warning && <MessageEditor context="autoDelete" values={{ ...values, rule: rule.name || 'No swearing' }} {...form.bind('warning')} value={rule.warning} />}
      <Checkbox label="On" {...form.check('enabled')} />
      <SaveRow label={item ? 'Save rule' : 'Add rule'} form={form} />
    </div>
  )
}

export function AutoDelete(props: FeatureProps) {
  const filters = (r: AutoDeleteRule) => [r.swears && 'swear words', r.nonAscii && 'non-ASCII characters', r.words.length > 0 && `${plural(r.words.length, 'word')}`, r.regex && 'a regex'].filter(Boolean).join(', ') || 'everything'
  return (
    <div style={stack}>
      <Intro>Deletes messages by itself. Messages from bots, moderators and admins are left alone.</Intro>
      <Items
        of={props}
        items={props.config.autoDelete}
        name={(r) => <>{r.name} <OffBadge on={r.enabled} /></>}
        describe={(r) => `Deletes ${filters(r)} in ${r.channelIds.length ? r.channelIds.map((id) => channelName(props.allChannels, id)).join(', ') : 'every channel'}${r.delay ? `, after ${spell(r.delay, 'second')}` : ''}`}
        Form={RuleForm}
        add="New rule"
        empty="There are no rules yet."
        remove={removeAutoDelete}
      />
    </div>
  )
}
