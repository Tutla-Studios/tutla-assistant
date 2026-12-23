'use client'

import { Checkbox, Input, Panel, Select } from '@tutla/design'
import { RegexField, SaveRow, useDraft, Words } from '@/website/dashboard/fields'
import { type FeatureProps, Intro } from '@/website/dashboard/tab'
import { columns, Pick, row, stack, title, useAction } from '@/website/dashboard/ui'
import { updateAutoBan } from './actions'
import { type AutoBanConfig, signCount } from './types'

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
