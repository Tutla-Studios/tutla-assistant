'use client'

import { useState } from 'react'
import { Avatar, Badge, Button, Checkbox, EmptyState, Input, Panel, Select, Textarea } from '@tutla/design'
import { FORM_LIMITS, type FormConfig, type FormQuestion, type SubmissionEntry, type SubmissionStatus } from './types'
import { embedMessage } from '@/lib/messages/message-spec'
import { decideSubmission, removeForm, updateForm } from './actions'
import { Items } from '@/website/dashboard/items'
import { type FeatureProps, Intro } from '@/website/dashboard/tab'
import { FromSaved, labelOf, OffBadge, Rows, SaveRow, useDraft } from '@/website/dashboard/fields'
import { MessageEditor } from '@/website/dashboard/message-editor'
import { columns, Pick, PickMany, row, stack, Status, text, title, useAction } from '@/website/dashboard/ui'

const blank = (): FormQuestion => ({ label: '', type: 'short', required: true, choices: [] })

const NEW_FORM: FormConfig = {
  id: 0, name: '', enabled: true, style: 'modal', questions: [blank()], submissionChannelId: '', application: false, roleIds: [], reviewerRoleIds: [], pingReviewers: false, requiredRoleIds: [], cooldownDays: 0,
  acceptMessage: embedMessage({ title: 'Accepted', description: 'Hi ${user.name}, your **${form.name}** in ${server.name} was accepted!\n\n${reason}', color: '#3fa45b' }),
  rejectMessage: embedMessage({ title: 'Rejected', description: 'Hi ${user.name}, your **${form.name}** in ${server.name} was rejected.\n\n${reason}', color: '#c94f4f' }),
  channelId: '', message: embedMessage({ title: 'Apply here', description: 'Press the button to start.' }), button: 'Apply', messageId: null,
}

/** One choice on each line. Keeps what was typed, so an empty line doesn't disappear while typing. */
function Choices({ values, onChange, disabled }: { values: string[]; onChange: (values: string[]) => void; disabled: boolean }) {
  const [typed, setTyped] = useState(values.join('\n'))
  return (
    <Textarea label="Choices" hint="One on each line." rows={3} value={typed} disabled={disabled} onChange={(e) => {
      setTyped(e.target.value)
      onChange(e.target.value.split('\n').map((c) => c.trim()).filter(Boolean))
    }} />
  )
}

function FormEditor({ item, close, serverId, channels, roles, allRoles, embeds, values, admin }: FeatureProps & { item: FormConfig | null; close: () => void }) {
  const { pending, result, run, clear } = useAction()
  const [value, set] = useDraft(item ?? NEW_FORM, clear)
  const modal = value.style === 'modal'
  const sample = { ...values, 'form.name': value.name || 'Staff application' }
  return (
    <div style={stack}>
      <div style={columns()}>
        <Input label="Name" placeholder="Staff application" value={value.name} maxLength={60} disabled={pending} onChange={(e) => set({ name: e.target.value })} />
        <Select
          label="Members fill it in"
          hint={modal ? 'Five questions at a time.' : 'They need to allow direct messages.'}
          value={value.style}
          disabled={pending}
          options={[{ value: 'modal', label: 'In a window in Discord' }, { value: 'course', label: 'As a course: one question at a time, in direct messages' }]}
          onChange={(e) => set({ style: e.target.value as FormConfig['style'] })}
        />
        <Pick label="Send answers to" value={value.submissionChannelId} options={channels} none="Choose a channel" disabled={pending} onChange={(submissionChannelId) => set({ submissionChannelId })} />
        <PickMany label="Only for these roles" hint="Empty means everyone." values={value.requiredRoleIds} options={allRoles} disabled={pending} onChange={(requiredRoleIds) => set({ requiredRoleIds })} />
        <Input label="Days before filling it in again" hint="0 for no wait, at most 30." type="number" min={0} max={30} value={value.cooldownDays} disabled={pending} onChange={(e) => set({ cooldownDays: Number(e.target.value) })} />
      </div>

      <Rows title="Questions" values={value.questions} blank={blank} add="Add question" max={FORM_LIMITS.questions} disabled={pending} onChange={(questions) => set({ questions })}>
        {(q, change) => (
          <>
            <div style={columns(200)}>
              <Input label="Question" value={q.label} maxLength={modal ? 100 : FORM_LIMITS.label} disabled={pending} onChange={(e) => change({ label: e.target.value })} />
              <Select
                label="Answer"
                value={q.type}
                disabled={pending}
                options={[{ value: 'short', label: 'A line of text' }, { value: 'long', label: 'Longer text' }, { value: 'choice', label: 'One of several choices' }]}
                onChange={(e) => change({ type: e.target.value as FormQuestion['type'] })}
              />
            </div>
            {q.type === 'choice' && <Choices values={q.choices} disabled={pending} onChange={(choices) => change({ choices })} />}
            <Checkbox label="Has to be answered" checked={q.required} disabled={pending} onChange={(e) => change({ required: e.target.checked })} />
          </>
        )}
      </Rows>

      <Checkbox label="This is an application" hint="Answers can be accepted or rejected, in Discord or here under Submissions. The member gets a direct message about it." checked={value.application} disabled={pending} onChange={(e) => set({ application: e.target.checked })} />
      {value.application && (
        <>
          <div style={columns()}>
            <PickMany label="Roles for accepted members" hint={admin ? "Only roles below Tutla Assistant's own." : "Only someone who manages the Discord server can add roles that moderate."} values={value.roleIds} options={roles} disabled={pending} onChange={(roleIds) => set({ roleIds })} />
            <PickMany label="Roles that can accept and reject" hint="People who manage the server, and its team on this website, always can." values={value.reviewerRoleIds} options={allRoles} disabled={pending} onChange={(reviewerRoleIds) => set({ reviewerRoleIds })} />
          </div>
          <Checkbox label="Mention those roles for a new application" checked={value.pingReviewers} disabled={pending} onChange={(e) => set({ pingReviewers: e.target.checked })} />
          <details>
            <summary style={{ ...text, cursor: 'pointer', color: 'var(--text-gold)' }}>Messages about being accepted or rejected</summary>
            <div style={{ ...stack, marginTop: 12 }}>
              <MessageEditor label="Accepted" context="formResult" values={sample} value={value.acceptMessage} disabled={pending} onChange={(acceptMessage) => set({ acceptMessage })} />
              <MessageEditor label="Rejected" context="formResult" values={sample} value={value.rejectMessage} disabled={pending} onChange={(rejectMessage) => set({ rejectMessage })} />
            </div>
          </details>
        </>
      )}

      <h4 style={title}>The message that opens it</h4>
      <div style={columns()}>
        <Pick label="Channel" value={value.channelId ?? ''} options={channels} none="Choose a channel" disabled={pending} onChange={(channelId) => set({ channelId })} />
        <Input label="Text on the button" value={value.button} maxLength={80} disabled={pending} onChange={(e) => set({ button: e.target.value })} />
      </div>
      <FromSaved embeds={embeds} disabled={pending} onPick={(message) => set({ message })} />
      <MessageEditor context="panel" values={values} value={value.message} disabled={pending} onChange={(message) => set({ message })} />
      <Checkbox label="Open" hint="When it isn't, the button stays but can't be pressed." checked={value.enabled} disabled={pending} onChange={(e) => set({ enabled: e.target.checked })} />
      <SaveRow label={item ? 'Save and update the message' : 'Make form'} pending={pending} result={result} save={() => run(() => updateForm(serverId, item?.id ?? null, value), item ? undefined : close)} onCancel={item ? undefined : close} />
    </div>
  )
}

export function Forms(props: FeatureProps) {
  return (
    <div style={stack}>
      <Intro>Ask members questions, and get the answers in a channel. Turn a form into an application to accept or reject people, and give them a role. Deleting a form also deletes its submissions.</Intro>
      <Items
        items={props.config.forms}
        name={(f) => <>{f.name} {f.application && <Badge variant="outline">Application</Badge>} <OffBadge on={f.enabled} /></>}
        describe={(f) => `${f.questions.length} ${f.questions.length === 1 ? 'question' : 'questions'}, ${f.style === 'modal' ? 'in a window' : 'as a course'}. Answers go to ${labelOf(props.channels, f.submissionChannelId, 'a deleted channel')}`}
        form={(item, close) => <FormEditor {...props} item={item} close={close} />}
        add="New form"
        empty="There are no forms yet."
        remove={(id) => removeForm(props.serverId, id)}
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

const when = (iso: string) => new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' })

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
        <div style={{ flex: 1, minWidth: 160 }}>
          <div style={{ ...title, fontSize: '0.86rem', overflowWrap: 'anywhere' }}>{entry.username}</div>
          <div style={{ ...text, fontSize: '0.74rem', overflowWrap: 'anywhere' }}>{entry.form} · {when(entry.createdAt)} UTC</div>
        </div>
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
          {entry.url && <p style={text}><a href={entry.url} target="_blank" rel="noreferrer" style={{ color: 'var(--text-gold)' }}>Open in Discord</a></p>}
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
