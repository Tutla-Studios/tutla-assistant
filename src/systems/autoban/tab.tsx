'use client'

import { Checkbox, Input, Panel, Select } from '@tutla/design'
import { RegexField, SaveRow, Words } from '@/website/dashboard/fields'
import { type FeatureProps, Intro } from '@/website/dashboard/tab'
import { columns, Pick, stack, title, checks } from '@/website/dashboard/ui'
import { updateAutoBan } from './actions'
import { type AutoBanConfig, signCount } from './types'
import { useForm } from '@/website/dashboard/form'

export function AutoBan({ serverId, config, channels, premium }: FeatureProps) {
  const form = useForm<AutoBanConfig>(config.autoBan, (value) => updateAutoBan(serverId, value))
  const { value, set, pending } = form
  const signs = signCount(value)
  return (
    <div style={stack}>
      <Intro>Looks at every account that joins, and removes the ones that look like spam. Bots are left alone, because only admins can add them.</Intro>
      <Panel style={stack}>
        <Checkbox label="On" {...form.check('enabled')} />
        <h3 style={title}>Signs of spam</h3>
        <div style={columns()}>
          <Input label="Account is younger than (days)" hint="0 doesn't look at this." type="number" min={0} max={365} {...form.number('minAgeDays')} />
          <Words label="Name contains" hint="With commas between them. Counts as one sign." {...form.bind('words')} />
          <RegexField {...form.bind('regex')} premium={premium} hint="For names. Counts as the same sign as the words." />
        </div>
        <div style={checks}>
          <Checkbox label="No avatar" {...form.check('noAvatar')} />
          <Checkbox label="Username looks random" hint="Ends in 4 or more digits, or has 6 consonants in a row." {...form.check('randomName')} />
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
            {...form.choose('action')}
            options={[{ value: 'ban', label: 'Ban them' }, { value: 'kick', label: 'Kick them' }, { value: 'timeout', label: 'Time them out for a day' }]}
          />
          <Pick label="Report to" {...form.pick('channelId')} options={channels} none="Nowhere" />
        </div>
        <SaveRow label="Save autoban" form={form} />
      </Panel>
    </div>
  )
}
