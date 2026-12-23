'use client'

import { useState } from 'react'
import { Avatar, Badge, Button, Checkbox, EmptyState, Input, Panel, Select, Textarea } from '@tutla/design'
import { FORM_LIMITS, type FormConfig, type FormQuestion, type SubmissionEntry, type SubmissionStatus } from './types'
import { embedMessage } from '@/lib/messages/message-spec'
import { decideSubmission, removeForm, updateForm } from './actions'
import { Items } from '@/website/dashboard/items'
import { type FeatureProps, type FormProps, Intro } from '@/website/dashboard/tab'
import { OffBadge, Rows, SaveRow, PanelMessage, plural, channelName, Entry, when, DiscordLink } from '@/website/dashboard/fields'
import { MessageEditor } from '@/website/dashboard/message-editor'
import { columns, Pick, PickMany, row, stack, Status, text, title, useAction } from '@/website/dashboard/ui'
import { useItemForm } from '@/website/dashboard/form'

const blank = (): FormQuestion => ({ label: '', type: 'short', required: true, choices: [] })

const NEW_FORM: FormConfig = {
  id: 0, name: '', enabled: true, style: 'modal', questions: [blank()], submissionChannelId: '', application: false, roleIds: [], reviewerRoleIds: [], pingReviewers: false, requiredRoleIds: [], cooldownDays: 0,
  acceptMessage: embedMessage({ title: 'Accepted', description: 'Hi ${user.name}, your **${form.name}** in ${server.name} was accepted!\n\n${reason}', color: '#3fa45b' }),
  rejectMessage: embedMessage({ title: 'Rejected', description: 'Hi ${user.name}, your **${form.name}** in ${server.name} was rejected.\n\n${reason}', color: '#c94f4f' }),
  channelId: '', message: embedMessage({ title: 'Apply here', description: 'Press the button to start.' }), button: 'Apply', messageId: null,
}

/** One choice on each line. Keeps what was typed, so an empty line doesn't disappear while typing. */
function Choices({ value, onChange, disabled }: { value: string[]; onChange: (value: string[]) => void; disabled: boolean }) {
  const [typed, setTyped] = useState(value.join('\n'))
  return (
    <Textarea label="Choices" hint="One on each line." rows={3} value={typed} disabled={disabled} onChange={(e) => {
      setTyped(e.target.value)
      onChange(e.target.value.split('\n').map((c) => c.trim()).filter(Boolean))
    }} />
  )
}

function FormEditor(props: FormProps<FormConfig>) {
  const { item, channels, roles, allRoles, embeds, values, admin } = props
  const form = useItemForm(props, NEW_FORM, updateForm)
  const { value } = form
  const modal = value.style === 'modal'
  const sample = { ...values, 'form.name': value.name || 'Staff application' }
  return (
    <div style={stack}>
      <div style={columns()}>
        <Input label="Name" placeholder="Staff application" {...form.text('name')} maxLength={60} />
        <Select
          label="Members fill it in"
          hint={modal ? 'Five questions at a time.' : 'They need to allow direct messages.'}
          {...form.choose('style')}
          options={[{ value: 'modal', label: 'In a window in Discord' }, { value: 'course', label: 'As a course: one question at a time, in direct messages' }]}
        />
        <Pick label="Send answers to" {...form.bind('submissionChannelId')} options={channels} none="Choose a channel" />
        <PickMany label="Only for these roles" hint="Empty means everyone." {...form.bind('requiredRoleIds')} options={allRoles} />
        <Input label="Days before filling it in again" hint="0 for no wait, at most 30." type="number" min={0} max={30} {...form.number('cooldownDays')} />
      </div>

      <Rows title="Questions" {...form.bind('questions')} blank={blank} add="Add question" max={FORM_LIMITS.questions}>
        {(q, fields) => (
          <>
            <div style={columns(200)}>
              <Input label="Question" {...fields.text('label')} maxLength={modal ? 100 : FORM_LIMITS.label} />
              <Select
                label="Answer"
                {...fields.choose('type')}
                options={[{ value: 'short', label: 'A line of text' }, { value: 'long', label: 'Longer text' }, { value: 'choice', label: 'One of several choices' }]}
              />
            </div>
            {q.type === 'choice' && <Choices {...fields.bind('choices')} />}
            <Checkbox label="Has to be answered" {...fields.check('required')} />
          </>
        )}
      </Rows>

      <Checkbox label="This is an application" hint="Answers can be accepted or rejected, in Discord or here under Submissions. The member gets a direct message about it." {...form.check('application')} />
      {value.application && (
        <>
          <div style={columns()}>
            <PickMany label="Roles for accepted members" hint={admin ? "Only roles below Tutla Assistant's own." : "Only someone who manages the Discord server can add roles that moderate."} {...form.bind('roleIds')} options={roles} />
            <PickMany label="Roles that can accept and reject" hint="People who manage the server, and its team on this website, always can." {...form.bind('reviewerRoleIds')} options={allRoles} />
          </div>
          <Checkbox label="Mention those roles for a new application" {...form.check('pingReviewers')} />
          <details>
            <summary style={{ ...text, cursor: 'pointer', color: 'var(--text-gold)' }}>Messages about being accepted or rejected</summary>
            <div style={{ ...stack, marginTop: 12 }}>
              <MessageEditor label="Accepted" context="formResult" values={sample} {...form.bind('acceptMessage')} />
              <MessageEditor label="Rejected" context="formResult" values={sample} {...form.bind('rejectMessage')} />
            </div>
          </details>
        </>
      )}

      <h4 style={title}>The message that opens it</h4>
      <div style={columns()}>
        <Pick label="Channel" {...form.bind('channelId')} value={value.channelId ?? ''} options={channels} none="Choose a channel" />
        <Input label="Text on the button" {...form.text('button')} maxLength={80} />
      </div>
      <PanelMessage embeds={embeds} values={values} {...form.bind('message')} />
      <Checkbox label="Open" hint="When it isn't, the button stays but can't be pressed." {...form.check('enabled')} />
      <SaveRow label={item ? 'Save and update the message' : 'Make form'} form={form} />
    </div>
  )
}

export function Forms(props: FeatureProps) {
  return (
    <div style={stack}>
      <Intro>Ask members questions, and get the answers in a channel. Turn a form into an application to accept or reject people, and give them a role. Deleting a form also deletes its submissions.</Intro>
      <Items
        of={props}
        items={props.config.forms}
        name={(f) => <>{f.name} {f.application && <Badge variant="outline">Application</Badge>} <OffBadge on={f.enabled} /></>}
        describe={(f) => `${plural(f.questions.length, 'question')}, ${f.style === 'modal' ? 'in a window' : 'as a course'}. Answers go to ${channelName(props.channels, f.submissionChannelId)}`}
        Form={FormEditor}
        add="New form"
        empty="There are no forms yet."
        remove={removeForm}
      />
    </div>
  )
}

// ── submissions ──────────────────────────────────────────────────────────────

const LOOK: Record<SubmissionStatus, { label: string; tone?: 'success' | 'error' | 'warning' }> = {
  open: { label: 'Waiting', tone: 'warning' },
  accepted: { label: 'Accepted', tone: 'success' },
  rejected: { label: 'Rejected', tone: 'error' },
  done: { label: 'Filled in' },
}

function Submission({ entry, serverId, own }: { entry: SubmissionEntry; serverId: string; own: boolean }) {
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  const { pending, result, run } = useAction()
  const decide = (accept: boolean) => run(() => decideSubmission(serverId, entry.id, accept, reason))
  const look = LOOK[entry.status]
  return (
    <Panel style={stack}>
      <div style={row}>
        <Avatar name={entry.username} src={entry.avatarUrl} size={36} />
        <Entry name={entry.username} minWidth={160}>{entry.form} · {when(entry.createdAt)}</Entry>
        <Badge variant="outline" tone={look.tone}>{look.label}</Badge>
        <Button size="sm" variant="ghost" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Close' : 'Read'}</Button>
      </div>
      {open && (
        <>
          <dl style={{ ...stack, gap: 12, margin: 0 }}>
            {entry.answers.map((a, i) => (
              <div key={i}>
                <dt style={{ ...text, fontWeight: 700, color: 'var(--text-strong)', overflowWrap: 'anywhere' }}>{a.question}</dt>
                <dd style={{ ...text, margin: 0, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{a.answer || 'No answer'}</dd>
              </div>
            ))}
          </dl>
          {entry.reviewerName && <p style={{ ...text, overflowWrap: 'anywhere' }}>{look.label} by {entry.reviewerName}{entry.reason && `: ${entry.reason}`}</p>}
          {entry.url && <p style={text}><DiscordLink url={entry.url} /></p>}
          {entry.status === 'open' && own && <p style={text}>This is your own application, so someone else has to decide about it.</p>}
          {entry.status === 'open' && !own && (
            <>
              <Textarea label="Reason (optional)" hint="They can see this." rows={2} maxLength={1000} value={reason} disabled={pending} onChange={(e) => setReason(e.target.value)} />
              <div style={row}>
                <Button size="sm" disabled={pending} onClick={() => decide(true)}>{pending ? 'Working…' : 'Accept'}</Button>
                <Button size="sm" variant="danger" disabled={pending} onClick={() => decide(false)}>Reject</Button>
              </div>
            </>
          )}
        </>
      )}
      {/* Outside of the part that closes, because the buttons go away once it is decided. */}
      {result && <Status result={result} />}
    </Panel>
  )
}

export function Submissions({ serverId, submissions, config, viewerDiscordId }: FeatureProps) {
  const [form, setForm] = useState('')
  const [status, setStatus] = useState('')
  const shown = submissions.filter((s) => (!form || String(s.formId) === form) && (!status || s.status === status))
  return (
    <div style={stack}>
      <Intro>What members filled in. Submissions are deleted 30 days after they were accepted, rejected or filled in. Applications that are still waiting stay.</Intro>
      <div style={columns()}>
        <Pick label="Form" value={form} none="All forms" options={config.forms.map((f) => ({ value: String(f.id), label: f.name }))} onChange={setForm} />
        <Pick label="Status" value={status} none="Everything" options={Object.entries(LOOK).map(([value, { label }]) => ({ value, label }))} onChange={setStatus} />
      </div>
      {shown.length ? shown.map((s) => <Submission key={s.id} entry={s} serverId={serverId} own={!!viewerDiscordId && s.userId === viewerDiscordId} />) : <EmptyState>{submissions.length ? 'Nothing fits that.' : 'Nobody has filled in a form yet.'}</EmptyState>}
    </div>
  )
}
