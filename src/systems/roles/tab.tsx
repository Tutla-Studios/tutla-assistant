'use client'

import { Input, Panel, Select } from '@tutla/design'
import type { AutoRoleConfig, ReactionRoleConfig, RoleOption } from './types'
import { embedMessage } from '@/lib/messages/message-spec'
import { removeReactionRole, updateAutoRoles, updateReactionRole } from './actions'
import { Items } from '@/website/dashboard/items'
import { type FeatureProps, type FormProps, Intro } from '@/website/dashboard/tab'
import { EmojiField, Rows, SaveRow, PanelMessage, plural, channelName } from '@/website/dashboard/fields'
import { columns, Pick, PickMany, stack } from '@/website/dashboard/ui'
import { useForm, useItemForm } from '@/website/dashboard/form'

const CAN = "Only roles below Tutla Assistant's own, that can't moderate."

export function AutoRoles({ serverId, config, roles }: FeatureProps) {
  const form = useForm<AutoRoleConfig>(config.autoRoles, (value) => updateAutoRoles(serverId, value))
  return (
    <div style={stack}>
      <Intro>Gives roles to everyone as soon as they join.</Intro>
      <Panel style={stack}>
        <div style={columns()}>
          <PickMany label="Roles for members" hint={CAN} {...form.bind('roleIds')} options={roles} />
          <PickMany label="Roles for bots" hint={CAN} {...form.bind('botRoleIds')} options={roles} />
        </div>
        <SaveRow label="Save autoroles" form={form} />
      </Panel>
    </div>
  )
}

const blank = (): RoleOption => ({ roleId: '', label: '', emoji: '', emojiKey: '' })

function RoleMessageForm(props: FormProps<ReactionRoleConfig>) {
  const { item, channels, roles, emojis, embeds, values } = props
  const form = useItemForm<ReactionRoleConfig>(props, { id: 0, name: '', channelId: '', message: embedMessage({ title: 'Choose your roles', description: 'Pick the ones you want.' }), style: 'buttons', mode: 'toggle', options: [blank()], messageId: null }, updateReactionRole)
  const { value } = form
  const reactions = value.style === 'reactions'
  return (
    <div style={stack}>
      <div style={columns()}>
        <Input label="Name" hint="Only shown here." placeholder="Colours" {...form.text('name')} maxLength={60} />
        <Pick label="Channel" {...form.bind('channelId')} options={channels} none="Choose a channel" />
        <Select
          label="Members choose with"
          {...form.choose('style')}
          options={[{ value: 'buttons', label: 'Buttons' }, { value: 'dropdown', label: 'A menu' }, { value: 'reactions', label: 'Reactions' }]}
        />
        <Select
          label="How many"
          {...form.choose('mode')}
          options={[{ value: 'toggle', label: 'As many as they like' }, { value: 'single', label: 'One at a time' }, { value: 'keep', label: "As many as they like, but they can't give them back" }]}
        />
      </div>
      <PanelMessage embeds={embeds} values={values} {...form.bind('message')} />
      <Rows title="Roles" {...form.bind('options')} blank={blank} add="Add role" max={reactions ? 20 : 25}>
        {(o, fields) => (
          <div style={columns(180)}>
            <Pick label="Role" {...fields.bind('roleId')} options={roles} none="Choose a role" />
            {!reactions && <Input label="Text" hint="Empty uses the role's name." {...fields.text('label')} maxLength={80} />}
            <EmojiField {...fields.bind('emoji')} emojis={emojis} required={reactions} />
          </div>
        )}
      </Rows>
      <SaveRow label={item ? 'Save and update the message' : 'Post it'} form={form} />
    </div>
  )
}

export function ReactionRoles(props: FeatureProps) {
  return (
    <div style={stack}>
      <Intro>A message where members give themselves roles. It keeps working after Tutla Assistant restarts. {CAN}</Intro>
      <Items
        of={props}
        items={props.config.reactionRoles}
        name={(r) => r.name}
        describe={(r) => `${plural(r.options.length, 'role')} in ${channelName(props.channels, r.channelId)}`}
        Form={RoleMessageForm}
        add="New role message"
        empty="There are no role messages yet."
        remove={removeReactionRole}
      />
    </div>
  )
}
