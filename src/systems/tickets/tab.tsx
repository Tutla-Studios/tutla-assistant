'use client'

import { Checkbox, Input, Select } from '@tutla/design'
import type { TicketOption, TicketPanelConfig } from './types'
import { embedMessage } from '@/lib/messages/message-spec'
import { removeTicketPanel, updateTicketPanel } from './actions'
import { Items } from '@/website/dashboard/items'
import { type FeatureProps, Intro } from '@/website/dashboard/tab'
import { EmojiField, FromSaved, labelOf, OffBadge, Rows, SaveRow, useDraft } from '@/website/dashboard/fields'
import { MessageEditor } from '@/website/dashboard/message-editor'
import { columns, Pick, PickMany, row, stack, title, useAction } from '@/website/dashboard/ui'

const blank = (): TicketOption => ({ label: '', description: '', emoji: '' })

const NEW_PANEL: TicketPanelConfig = {
  id: 0, name: '', enabled: true, channelId: '', style: 'dropdown', options: [{ label: 'Support', description: 'Ask the staff something', emoji: '' }], kind: 'thread', categoryId: null,
  message: embedMessage({ title: 'Need help?', description: 'Open a ticket below, and the staff will help you.' }),
  staffRoleIds: [], pingStaff: true, askReason: false, limit: 1, transcriptChannelId: null, messageId: null,
  openMessage: embedMessage({ title: '${ticket.type}', description: 'Hi ${user.name}, the staff will be with you soon. Tell us everything we should know.\n\n${ticket.reason}' }, '${user.mention}'),
}

function PanelForm({ item, close, serverId, channels, categories, allRoles, emojis, embeds, values }: FeatureProps & { item: TicketPanelConfig | null; close: () => void }) {
  const { pending, result, run, clear } = useAction()
  const [value, set] = useDraft(item ?? NEW_PANEL, clear)
  return (
    <div style={stack}>
      <div style={columns()}>
        <Input label="Name" hint="Only shown here." placeholder="Support" value={value.name} maxLength={60} disabled={pending} onChange={(e) => set({ name: e.target.value })} />
        <Pick label="Channel" value={value.channelId} options={channels} none="Choose a channel" disabled={pending} onChange={(channelId) => set({ channelId })} />
        <Select label="Members open one with" value={value.style} disabled={pending} options={[{ value: 'dropdown', label: 'A menu' }, { value: 'buttons', label: 'Buttons' }]} onChange={(e) => set({ style: e.target.value as TicketPanelConfig['style'] })} />
      </div>
      <FromSaved embeds={embeds} disabled={pending} onPick={(message) => set({ message })} />
      <MessageEditor context="panel" values={values} value={value.message} disabled={pending} onChange={(message) => set({ message })} />
      <Rows title="Kinds of ticket" values={value.options} blank={blank} add="Add a kind of ticket" max={25} disabled={pending} onChange={(options) => set({ options })}>
        {(o, change) => (
          <div style={columns(180)}>
            <Input label="Name" value={o.label} maxLength={80} disabled={pending} onChange={(e) => change({ label: e.target.value })} />
            {value.style === 'dropdown' && <Input label="Description (optional)" value={o.description} maxLength={100} disabled={pending} onChange={(e) => change({ description: e.target.value })} />}
            <EmojiField value={o.emoji} emojis={emojis} disabled={pending} onChange={(emoji) => change({ emoji })} />
          </div>
        )}
      </Rows>

      <h4 style={title}>The tickets</h4>
      <div style={columns()}>
        <Select
          label="A ticket is"
          value={value.kind}
          disabled={pending}
          options={[{ value: 'thread', label: 'A private thread in that channel' }, { value: 'channel', label: 'A channel of its own' }]}
          onChange={(e) => set({ kind: e.target.value as TicketPanelConfig['kind'] })}
        />
        {value.kind === 'channel' && <Pick label="Category for the channels" value={value.categoryId ?? ''} options={categories} none="No category" disabled={pending} onChange={(id) => set({ categoryId: id || null })} />}
        <PickMany label="Roles that can see tickets" hint="They can also claim, close and delete them. People who can manage channels always can." values={value.staffRoleIds} options={allRoles} disabled={pending} onChange={(staffRoleIds) => set({ staffRoleIds })} />
        <Input label="Open tickets per member" type="number" min={1} max={10} value={value.limit} disabled={pending} onChange={(e) => set({ limit: Number(e.target.value) })} />
        <Pick label="Post transcripts in" value={value.transcriptChannelId ?? ''} options={channels} none="Nowhere" disabled={pending} onChange={(id) => set({ transcriptChannelId: id || null })} />
      </div>
      <div style={{ ...row, gap: 24 }}>
        <Checkbox label="On" checked={value.enabled} disabled={pending} onChange={(e) => set({ enabled: e.target.checked })} />
        <Checkbox label="Notify those roles of a new ticket" checked={value.pingStaff} disabled={pending} onChange={(e) => set({ pingStaff: e.target.checked })} />
        <Checkbox label="Ask what it is about first" checked={value.askReason} disabled={pending} onChange={(e) => set({ askReason: e.target.checked })} />
      </div>
      <MessageEditor label="First message in a ticket" context="ticket" values={values} value={value.openMessage} disabled={pending} onChange={(openMessage) => set({ openMessage })} />
      <SaveRow label={item ? 'Save and update the message' : 'Post it'} pending={pending} result={result} save={() => run(() => updateTicketPanel(serverId, item?.id ?? null, value), item ? undefined : close)} onCancel={item ? undefined : close} />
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
        items={props.config.ticketPanels}
        name={(p) => <>{p.name} <OffBadge on={p.enabled} /></>}
        describe={(p) => `${p.options.map((o) => o.label).join(', ')}, in ${labelOf(props.channels, p.channelId, 'a deleted channel')}`}
        form={(item, close) => <PanelForm {...props} item={item} close={close} />}
        add="New ticket panel"
        empty="There are no ticket panels yet."
        remove={(id) => removeTicketPanel(props.serverId, id)}
      />
    </div>
  )
}
