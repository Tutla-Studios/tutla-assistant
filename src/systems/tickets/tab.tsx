'use client'

import { Checkbox, Input, Select } from '@tutla/design'
import type { TicketOption, TicketPanelConfig } from './types'
import { embedMessage } from '@/lib/messages/message-spec'
import { removeTicketPanel, updateTicketPanel } from './actions'
import { Items } from '@/website/dashboard/items'
import { type FeatureProps, type FormProps, Intro } from '@/website/dashboard/tab'
import { EmojiField, OffBadge, Rows, SaveRow, PanelMessage, channelName } from '@/website/dashboard/fields'
import { MessageEditor } from '@/website/dashboard/message-editor'
import { columns, Pick, PickMany, stack, title, checks } from '@/website/dashboard/ui'
import { useItemForm } from '@/website/dashboard/form'

const blank = (): TicketOption => ({ label: '', description: '', emoji: '' })

const NEW_PANEL: TicketPanelConfig = {
  id: 0, name: '', enabled: true, channelId: '', style: 'dropdown', options: [{ label: 'Support', description: 'Ask the staff something', emoji: '' }], kind: 'thread', categoryId: null,
  message: embedMessage({ title: 'Need help?', description: 'Open a ticket below, and the staff will help you.' }),
  staffRoleIds: [], pingStaff: true, askReason: false, limit: 1, transcriptChannelId: null, messageId: null,
  openMessage: embedMessage({ title: '${ticket.type}', description: 'Hi ${user.name}, the staff will be with you soon. Tell us everything we should know.\n\n${ticket.reason}' }, '${user.mention}'),
}

function PanelForm(props: FormProps<TicketPanelConfig>) {
  const { item, channels, categories, allRoles, emojis, embeds, values } = props
  const form = useItemForm(props, NEW_PANEL, updateTicketPanel)
  const { value } = form
  return (
    <div style={stack}>
      <div style={columns()}>
        <Input label="Name" hint="Only shown here." placeholder="Support" {...form.text('name')} maxLength={60} />
        <Pick label="Channel" {...form.bind('channelId')} options={channels} none="Choose a channel" />
        <Select label="Members open one with" {...form.choose('style')} options={[{ value: 'dropdown', label: 'A menu' }, { value: 'buttons', label: 'Buttons' }]} />
      </div>
      <PanelMessage embeds={embeds} values={values} {...form.bind('message')} />
      <Rows title="Kinds of ticket" {...form.bind('options')} blank={blank} add="Add a kind of ticket" max={25}>
        {(o, fields) => (
          <div style={columns(180)}>
            <Input label="Name" {...fields.text('label')} maxLength={80} />
            {value.style === 'dropdown' && <Input label="Description (optional)" {...fields.text('description')} maxLength={100} />}
            <EmojiField {...fields.bind('emoji')} emojis={emojis} />
          </div>
        )}
      </Rows>

      <h4 style={title}>The tickets</h4>
      <div style={columns()}>
        <Select
          label="A ticket is"
          {...form.choose('kind')}
          options={[{ value: 'thread', label: 'A private thread in that channel' }, { value: 'channel', label: 'A channel of its own' }]}
        />
        {value.kind === 'channel' && <Pick label="Category for the channels" {...form.pick('categoryId')} options={categories} none="No category" />}
        <PickMany label="Roles that can see tickets" hint="They can also claim, close and delete them. People who can manage channels always can." {...form.bind('staffRoleIds')} options={allRoles} />
        <Input label="Open tickets per member" type="number" min={1} max={10} {...form.number('limit')} />
        <Pick label="Post transcripts in" {...form.pick('transcriptChannelId')} options={channels} none="Nowhere" />
      </div>
      <div style={checks}>
        <Checkbox label="On" {...form.check('enabled')} />
        <Checkbox label="Notify those roles of a new ticket" {...form.check('pingStaff')} />
        <Checkbox label="Ask what it is about first" {...form.check('askReason')} />
      </div>
      <MessageEditor label="First message in a ticket" context="ticket" values={values} {...form.bind('openMessage')} />
      <SaveRow label={item ? 'Save and update the message' : 'Post it'} form={form} />
    </div>
  )
}

export function Tickets(props: FeatureProps) {
  return (
    <div style={stack}>
      <Intro>
        A message where members open a ticket: a private place to talk to the staff. Every ticket has buttons to close, claim, save and
        delete it. Tutla Assistant stores only these panels, and the tickets themselves stay in Discord.
      </Intro>
      <Items
        of={props}
        items={props.config.ticketPanels}
        name={(p) => <>{p.name} <OffBadge on={p.enabled} /></>}
        describe={(p) => `${p.options.map((o) => o.label).join(', ')}, in ${channelName(props.channels, p.channelId)}`}
        Form={PanelForm}
        add="New ticket panel"
        empty="There are no ticket panels yet."
        remove={removeTicketPanel}
      />
    </div>
  )
}
