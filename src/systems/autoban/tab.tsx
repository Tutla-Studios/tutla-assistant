'use client'

import { Checkbox, Input, Panel, Select } from '@tutla/design'
import { RegexField, SaveRow, Words } from '@/website/dashboard/fields'
import { type FeatureProps, Intro } from '@/website/dashboard/tab'
import { columns, Pick, PickMany, stack, text, title, checks } from '@/website/dashboard/ui'
import { updateAutoBan } from './actions'
import { type AutoBanConfig, NAME_PATTERNS, type NamePattern, signCount } from './types'
import { useForm } from '@/website/dashboard/form'

export function AutoBan({ serverId, config, channels, roles, premium }: FeatureProps) {
  const form = useForm<AutoBanConfig>(config.autoBan, (value) => updateAutoBan(serverId, value))
  const { value, set, pending } = form
  const signs = signCount(value)
  return (
    <div style={stack}>
      <Intro>
        Looks at every account that joins, and acts on the ones that look like spam: when they have enough of the signs below. Bots are only looked at for whether
        Discord verified them.
      </Intro>
      <Panel style={stack}>
        <Checkbox label="On" {...form.check('enabled')} />
        <h3 style={title}>Signs of spam</h3>
        <div style={columns()}>
          <Input label="Account is younger than (days)" hint="0 doesn't look at this." type="number" min={0} max={3650} {...form.number('minAgeDays')} />
          <Input label="…but at least this old doesn't count (days)" hint="For a range of ages. 0: no upper end." type="number" min={0} max={3650} {...form.number('maxAgeDays')} />
          <Words label="Account made on" hint="Days of known spam waves, like 2025-06-07." {...form.bind('createdOn')} />
          <Words label="Name contains" hint="With commas between them. Counts as one sign." {...form.bind('words')} />
          <RegexField {...form.bind('regex')} premium={premium} hint="For names. Counts as the same sign as the words." />
          <Words label="Server tags" hint="The tag next to their name, like RAID. Case sensitive, at most 4 characters." {...form.bind('tags')} />
        </div>
        <div style={checks}>
          <Checkbox label="No avatar" {...form.check('noAvatar')} />
          <Checkbox label="Username looks random" hint="Ends in 4 or more digits, or has 6 consonants in a row." {...form.check('randomName')} />
          <Checkbox label="Bots that Discord didn't verify" hint="Enough by itself." {...form.check('unverifiedBots')} />
        </div>
        <PickMany
          label="Generated names"
          hint="Counts as the same sign as a random name."
          value={value.namePatterns}
          options={Object.entries(NAME_PATTERNS).map(([v, p]) => ({ value: v, label: p.label }))}
          disabled={pending}
          onChange={(namePatterns) => set({ namePatterns: namePatterns as NamePattern[] })}
        />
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
            {...form.choose('action')}
            options={[
              { value: 'ban', label: 'Ban them' }, { value: 'kick', label: 'Kick them' }, { value: 'timeout', label: 'Time them out for a day' },
              { value: 'warn', label: 'Warn them' }, { value: 'none', label: 'Only the role, message and report' },
            ]}
          />
          <Pick label="Also give this role" {...form.pick('roleId')} options={roles} none="No role" />
          <Pick label="Report to" {...form.pick('channelId')} options={channels} none="Nowhere" />
        </div>
        <Input label="Send them a message first" hint="${server.name} works. Empty: none. Tell them how to appeal." maxLength={1000} {...form.text('dm')} />
        <Checkbox label="Make a moderation case" hint="So it shows in Cases and counts like any other punishment." {...form.check('makeCase')} />
        <p style={text}>{signs} sign{signs === 1 ? '' : 's'} looked at.</p>
        <SaveRow label="Save join guard" form={form} />
      </Panel>
    </div>
  )
}
