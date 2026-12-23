'use client'

import { Input, Panel, Select } from '@tutla/design'
import type { AutoRoleConfig, ReactionRoleConfig, RoleOption } from './types'
import { embedMessage } from '@/lib/messages/message-spec'
import { removeReactionRole, updateAutoRoles, updateReactionRole } from './actions'
import { Items } from '@/website/dashboard/items'
import { type FeatureProps, Intro } from '@/website/dashboard/tab'
import { EmojiField, FromSaved, labelOf, Rows, SaveRow, useDraft } from '@/website/dashboard/fields'
import { MessageEditor } from '@/website/dashboard/message-editor'
import { columns, Pick, PickMany, stack, useAction } from '@/website/dashboard/ui'

const CAN = "Only roles below Tutla Assistant's own, that can't moderate."

export function AutoRoles({ serverId, config, roles }: FeatureProps) {
  const { pending, result, run, clear } = useAction()
  const [value, set] = useDraft<AutoRoleConfig>(config.autoRoles, clear)
  return (
    <div style={stack}>
      <Intro>Gives roles to everyone as soon as they join.</Intro>
      <Panel style={stack}>
        <div style={columns()}>
          <PickMany label="Roles for members" hint={CAN} values={value.roleIds} options={roles} disabled={pending} onChange={(roleIds) => set({ roleIds })} />
          <PickMany label="Roles for bots" hint={CAN} values={value.botRoleIds} options={roles} disabled={pending} onChange={(botRoleIds) => set({ botRoleIds })} />
        </div>
        <SaveRow label="Save autoroles" pending={pending} result={result} save={() => run(() => updateAutoRoles(serverId, value))} />
      </Panel>
    </div>
  )
}

const blank = (): RoleOption => ({ roleId: '', label: '', emoji: '', emojiKey: '' })

function RoleMessageForm({ item, close, serverId, channels, roles, emojis, embeds, values }: FeatureProps & { item: ReactionRoleConfig | null; close: () => void }) {
  const { pending, result, run, clear } = useAction()
  const [value, set] = useDraft<ReactionRoleConfig>(
    item ?? { id: 0, name: '', channelId: '', message: embedMessage({ title: 'Choose your roles', description: 'Pick the ones you want.' }), style: 'buttons', mode: 'toggle', options: [blank()], messageId: null },
    clear,
  )
  const reactions = value.style === 'reactions'
  return (
    <div style={stack}>
      <div style={columns()}>
        <Input label="Name" hint="Only shown here." placeholder="Colours" value={value.name} maxLength={60} disabled={pending} onChange={(e) => set({ name: e.target.value })} />
        <Pick label="Channel" value={value.channelId} options={channels} none="Choose a channel" disabled={pending} onChange={(channelId) => set({ channelId })} />
        <Select
          label="Members choose with"
          value={value.style}
          disabled={pending}
          options={[{ value: 'buttons', label: 'Buttons' }, { value: 'dropdown', label: 'A menu' }, { value: 'reactions', label: 'Reactions' }]}
          onChange={(e) => set({ style: e.target.value as ReactionRoleConfig['style'] })}
        />
        <Select
          label="How many"
          value={value.mode}
          disabled={pending}
          options={[{ value: 'toggle', label: 'As many as they like' }, { value: 'single', label: 'One at a time' }, { value: 'keep', label: "As many as they like, but they can't give them back" }]}
          onChange={(e) => set({ mode: e.target.value as ReactionRoleConfig['mode'] })}
        />
      </div>
      <FromSaved embeds={embeds} disabled={pending} onPick={(message) => set({ message })} />
      <MessageEditor context="panel" values={values} value={value.message} disabled={pending} onChange={(message) => set({ message })} />
      <Rows title="Roles" values={value.options} blank={blank} add="Add role" max={reactions ? 20 : 25} disabled={pending} onChange={(options) => set({ options })}>
        {(o, change) => (
          <div style={columns(180)}>
            <Pick label="Role" value={o.roleId} options={roles} none="Choose a role" disabled={pending} onChange={(roleId) => change({ roleId })} />
            {!reactions && <Input label="Text" hint="Empty uses the role's name." value={o.label} maxLength={80} disabled={pending} onChange={(e) => change({ label: e.target.value })} />}
            <EmojiField value={o.emoji} emojis={emojis} required={reactions} disabled={pending} onChange={(emoji) => change({ emoji })} />
          </div>
        )}
      </Rows>
      <SaveRow label={item ? 'Save and update the message' : 'Post it'} pending={pending} result={result} save={() => run(() => updateReactionRole(serverId, item?.id ?? null, value), item ? undefined : close)} onCancel={item ? undefined : close} />
    </div>
  )
}

export function ReactionRoles(props: FeatureProps) {
  return (
    <div style={stack}>
      <Intro>A message where members give themselves roles. It keeps working after Tutla Assistant restarts. {CAN}</Intro>
      <Items
        items={props.config.reactionRoles}
        name={(r) => r.name}
        describe={(r) => `${r.options.length} ${r.options.length === 1 ? 'role' : 'roles'} in ${labelOf(props.channels, r.channelId, 'a deleted channel')}`}
        form={(item, close) => <RoleMessageForm {...props} item={item} close={close} />}
        add="New role message"
        empty="There are no role messages yet."
        remove={(id) => removeReactionRole(props.serverId, id)}
      />
    </div>
  )
}
