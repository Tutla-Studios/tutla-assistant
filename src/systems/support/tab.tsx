'use client'

import { useState } from 'react'
import { Badge, Button, Checkbox, EmptyState, Input, Panel } from '@tutla/design'
import { Entry, SaveRow, SureButton, Words } from '@/website/dashboard/fields'
import { useForm } from '@/website/dashboard/form'
import { MessageEditor } from '@/website/dashboard/message-editor'
import { Intro, type FeatureProps } from '@/website/dashboard/tab'
import { checks, columns, PickMany, row, stack, Status, text, useAction, type Option } from '@/website/dashboard/ui'
import { deleteSupportTopic, saveSupportTopic } from './actions'
import { BLANK_TOPIC, type SupportTopicView } from './types'

function TopicForm({ serverId, topic, roles, values, close }: { serverId: string; topic: SupportTopicView | null; roles: Option[]; values: Record<string, string>; close: () => void }) {
  const form = useForm(topic ?? { ...BLANK_TOPIC, id: 0, uses: 0 }, (v) => saveSupportTopic(serverId, topic?.id ?? null, v), close)
  return (
    <Panel style={stack}>
      <div style={columns()}>
        <Input label="Name" hint="One word, like rules" maxLength={32} {...form.text('name')} />
        <Input label="What it is about" hint="Shown when choosing one" maxLength={100} {...form.text('description')} />
      </div>
      <Words label="More names" value={form.value.aliases} disabled={form.pending} onChange={(aliases) => form.set({ aliases })} />
      <MessageEditor context="support" values={values} {...form.bind('message')} />
      <div style={checks}>
        <Checkbox label="Private" hint="Only whoever asked sees it, or it goes in a direct message." {...form.check('hidden')} />
        <Checkbox label="Anyone may send it" {...form.check('everyone')} />
        <Checkbox label="Delete the text command" {...form.check('deleteCommand')} />
      </div>
      {!form.value.everyone && <PickMany label="Who may send it" hint="Empty: staff with the support permission." value={form.value.roleIds} options={roles} disabled={form.pending} onChange={(roleIds) => form.set({ roleIds })} />}
      <SaveRow label="Save" form={form} />
    </Panel>
  )
}

/** Support messages, for the dashboard and for staff who may change them. */
export function SupportTopics({ serverId, topics, roles, values, prefix }: { serverId: string; topics: SupportTopicView[]; roles: Option[]; values: Record<string, string>; prefix: string }) {
  const [editing, setEditing] = useState<SupportTopicView | 'new' | null>(null)
  const { pending, result, run } = useAction()
  return (
    <div style={stack}>
      <Intro>
        Saved answers staff send with <code>/support</code> or <code>{prefix}support rules @member</code>. Reply to a message with <code>{prefix}support rules</code> to answer
        its author. Every use counts as support for staff management.
      </Intro>
      {editing ? (
        <TopicForm serverId={serverId} topic={editing === 'new' ? null : editing} roles={roles} values={values} close={() => setEditing(null)} />
      ) : (
        <div><Button size="sm" onClick={() => setEditing('new')}>Add a support message</Button></div>
      )}
      {topics.length === 0 && !editing && <EmptyState>No support messages yet.</EmptyState>}
      {topics.map((t) => (
        <Panel key={t.id} style={row}>
          <Entry name={`${prefix}support ${t.name}`}>{t.description || <span style={text}>No description</span>}</Entry>
          {t.aliases.length > 0 && <Badge variant="outline">{t.aliases.join(', ')}</Badge>}
          {t.hidden && <Badge variant="outline">Private</Badge>}
          <span style={text}>Used {t.uses.toLocaleString('en')} times</span>
          <Button size="sm" variant="ghost" disabled={pending} onClick={() => setEditing(t)}>Edit</Button>
          <SureButton sure="Really delete?" disabled={pending} onClick={() => run(() => deleteSupportTopic(serverId, t.id))}>Delete</SureButton>
        </Panel>
      ))}
      <Status result={result} done="Deleted" />
    </div>
  )
}

export function Support({ serverId, support, allRoles, values, moderation }: FeatureProps) {
  return <SupportTopics serverId={serverId} topics={support} roles={allRoles} values={values} prefix={moderation.prefix} />
}
