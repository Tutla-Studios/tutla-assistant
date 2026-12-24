'use client'

import { useState } from 'react'
import { Badge, Button, Checkbox, EmptyState, Input, Note, Panel, Select, Textarea } from '@tutla/design'
import { Entry, Rows, SaveRow, SureButton, when } from '@/website/dashboard/fields'
import { fieldsOf, useForm, type Fields } from '@/website/dashboard/form'
import { MessageEditor } from '@/website/dashboard/message-editor'
import { Intro, type FeatureProps } from '@/website/dashboard/tab'
import { checks, columns, fieldLabel, Pick, PickMany, row, stack, Status, text, title, useAction, type Option } from '@/website/dashboard/ui'
import { deleteTask, saveTask, updateStaffAccess, updateStaffRoles, updateStaffSettings, makeLadder } from './actions'
import { PremiumNote } from './tab'
import { ALL_STAFF_PERMISSIONS, STAFF_PERMISSIONS, type StaffPermission } from './permissions'
import { CASE_TYPE_KEYS, CASE_TYPES, LADDER_TEMPLATES, METRICS, QUOTA_METRICS, type LadderRole, type QuizQuestion, type StaffSettings, type TaskView } from './types'

/** The fields of a part of the settings, like `points`. */
function part<T, K extends keyof T>(value: T, set: (c: Partial<T>) => void, key: K, disabled: boolean): Fields<T[K]> {
  return fieldsOf(value[key], (c) => set({ [key]: { ...value[key], ...c } } as Partial<T>), disabled)
}

const PERMISSION_OPTIONS = ALL_STAFF_PERMISSIONS.map((p) => ({ value: p, label: STAFF_PERMISSIONS[p] }))

function Locked({ locked }: { locked: boolean }) {
  return locked ? <Note tone="warning">Only the owner of the server can change the staff settings.</Note> : null
}

// ── roles and ladder ────────────────────────────────────────────────────────

type RoleRow = Omit<LadderRole, 'name' | 'color' | 'members'>

function Tree({ roles, names }: { roles: RoleRow[]; names: (id: string) => string }) {
  const ladder = roles.filter((r) => r.ladder)
  if (!ladder.length) return <p style={text}>No roles are on the ladder yet. Tick &quot;On the ladder&quot; on a role to add it.</p>
  const children = (id: string | null) => ladder.filter((r) => (id ? r.parentIds.includes(id) : !r.parentIds.length)).sort((a, b) => a.rank - b.rank)
  const draw = (r: RoleRow, depth: number, seen: Set<string>): React.ReactNode => (
    <li key={`${r.roleId}-${depth}`} style={{ margin: '6px 0' }}>
      <span style={{ ...title, fontSize: '0.85rem' }}>{names(r.roleId)}</span>
      <span style={text}>
        {' '}· {r.promoteAt === null ? 'given by hand' : `${r.promoteAt} points to reach`}{r.keepAt !== null && `, ${r.keepAt} to keep`}{r.branch && ` · ${r.branch}`}
      </span>
      {!seen.has(r.roleId) && children(r.roleId).length > 0 && <ul style={{ paddingLeft: 20, borderLeft: '1px solid var(--border-1)', margin: '4px 0 0 6px' }}>{children(r.roleId).map((c) => draw(c, depth + 1, new Set([...seen, r.roleId])))}</ul>}
    </li>
  )
  return <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>{children(null).map((r) => draw(r, 0, new Set()))}</ul>
}

export function StaffRoles({ serverId, staff, allRoles, admin }: FeatureProps) {
  const initial: RoleRow[] = staff.roles.map((r) => ({
    roleId: r.roleId, permissions: r.permissions, rank: r.rank, ladder: r.ladder, parentIds: r.parentIds, promoteAt: r.promoteAt, keepAt: r.keepAt, approval: r.approval, quota: r.quota, branch: r.branch,
  }))
  const form = useForm<{ roles: RoleRow[] }>({ roles: initial }, (v) => updateStaffRoles(serverId, v.roles))
  const access = useForm({ teamPermissions: staff.teamPermissions, limited: staff.teamLimited, ownerOnly: staff.ownerOnly }, (v) =>
    updateStaffAccess(serverId, { teamPermissions: v.limited ? v.teamPermissions : null, ownerOnly: v.ownerOnly }))
  const template = useAction()
  const [picked, setPicked] = useState('community')
  const names = (id: string) => allRoles.find((r) => r.value === id)?.label ?? '@deleted role'
  const disabled = form.pending || staff.locked || !admin
  const roles = form.value.roles
  return (
    <div style={stack}>
      <PremiumNote staff={staff} />
      <Locked locked={staff.locked} />
      <Intro>
        Members with a staff role are staff. Each role says what its members may do with the bot, and where it is on the staff ladder:
        how many points it takes to be promoted to it, and how many to keep it. The ladder can branch, so a role can lead to several others.
      </Intro>
      <Panel style={stack}>
        <h3 style={title}>The ladder</h3>
        <Tree roles={roles} names={names} />
      </Panel>
      <Panel style={stack}>
        <h3 style={title}>Start from a ready-made ladder</h3>
        <p style={text}>Makes the roles in Discord, or uses the ones with the same names, and puts them on the ladder. You can change everything afterwards.</p>
        <div style={row}>
          <Select aria-label="Ladder" value={picked} disabled={disabled} options={Object.entries(LADDER_TEMPLATES).map(([value, t]) => ({ value, label: t.label }))} onChange={(e) => setPicked(e.target.value)} />
          <Button size="sm" disabled={disabled || template.pending} onClick={() => template.run(() => makeLadder(serverId, picked))}>Make it</Button>
          <Status result={template.result} done="Made. Reload to see it." />
        </div>
      </Panel>
      <Panel style={stack}>
        <Rows
          title="Staff roles"
          value={roles}
          onChange={(next) => form.set({ roles: next })}
          blank={() => ({ roleId: '', permissions: ['warn', 'note', 'support'] as StaffPermission[], rank: roles.length, ladder: true, parentIds: [], promoteAt: null, keepAt: null, approval: true, quota: {}, branch: '' })}
          add="Add a staff role"
          max={30}
          disabled={disabled}
        >
          {(r, f) => (
            <>
              <div style={columns(200)}>
                <Pick label="Role" value={r.roleId} disabled={disabled} onChange={(v) => f.set({ roleId: v })} options={allRoles} none="Choose a role" />
                <Input label="Seniority" hint="Higher is more senior." type="number" min={0} max={1000} {...f.number('rank')} />
                <Input label="Branch" hint="Like Development. Only for the tree." maxLength={50} {...f.text('branch')} />
              </div>
              <PickMany label="What they may do" value={r.permissions} options={PERMISSION_OPTIONS} disabled={disabled} onChange={(v) => f.set({ permissions: v as StaffPermission[] })} />
              <div style={checks}>
                <Checkbox label="On the ladder" {...f.check('ladder')} />
                {r.ladder && <Checkbox label="Promotions to it always need approval" {...f.check('approval')} />}
              </div>
              {r.ladder && (
                <>
                  <div style={columns(200)}>
                    <PickMany label="Comes after" hint="Empty for the first rung." value={r.parentIds} options={roles.filter((x) => x.ladder && x.roleId && x.roleId !== r.roleId).map((x) => ({ value: x.roleId, label: names(x.roleId) }))} disabled={disabled} onChange={(v) => f.set({ parentIds: v })} />
                    <Input label="Points to be promoted to it" hint="Empty: only by hand." type="number" min={0} value={r.promoteAt ?? ''} disabled={disabled} onChange={(e) => f.set({ promoteAt: e.target.value === '' ? null : Number(e.target.value) })} />
                    <Input label="Points to keep it" hint="Empty: no minimum." type="number" min={0} value={r.keepAt ?? ''} disabled={disabled} onChange={(e) => f.set({ keepAt: e.target.value === '' ? null : Number(e.target.value) })} />
                  </div>
                  <details>
                    <summary style={fieldLabel}>Quota for each period</summary>
                    <div style={{ ...columns(180), marginTop: 10 }}>
                      {Object.entries(QUOTA_METRICS).map(([k, label]) => (
                        <Input key={k} label={label} type="number" min={0} value={r.quota[k] ?? ''} disabled={disabled} onChange={(e) => f.set({ quota: { ...r.quota, [k]: Number(e.target.value) || 0 } })} />
                      ))}
                    </div>
                  </details>
                </>
              )}
            </>
          )}
        </Rows>
        {!staff.locked && admin && <SaveRow label="Save staff roles" form={form} />}
      </Panel>
      <Panel style={stack}>
        <h3 style={title}>The team</h3>
        <p style={text}>People on the team (in the Team tab) with a connected Discord account count as staff on Discord too.</p>
        <Checkbox label="Limit what team members may do" checked={access.value.limited} disabled={disabled} onChange={(e) => access.set({ limited: e.target.checked })} />
        {access.value.limited && <PickMany label="Team members may" value={access.value.teamPermissions} options={PERMISSION_OPTIONS} disabled={disabled} onChange={(v) => access.set({ teamPermissions: v as StaffPermission[] })} />}
        <Checkbox label="Only the owner may change the staff settings" hint={staff.isOwner ? undefined : 'Only the owner can change this.'} checked={access.value.ownerOnly} disabled={disabled || !staff.isOwner} onChange={(e) => access.set({ ownerOnly: e.target.checked })} />
        {!staff.locked && admin && <SaveRow label="Save" form={access} />}
      </Panel>
    </div>
  )
}

// ── scoring ─────────────────────────────────────────────────────────────────

const POINT_FIELDS: [keyof Omit<StaffSettings['points'], 'cases' | 'channels' | 'ignoredChannels' | 'messageCooldown'>, string][] = [
  ['message', 'A message'], ['voiceMinute', 'A minute in voice'], ['support', 'A support message'], ['ticketClaim', 'Claiming a ticket'],
  ['ticketClose', 'Closing a ticket'], ['application', 'Reviewing an application'], ['giveaway', 'Hosting a giveaway'], ['task', 'A task done'],
  ['reviewStar', 'Each star of a review'], ['dutyMinute', 'A minute on duty'], ['pardoned', 'One of their cases pardoned'],
]

function useSettings(serverId: string, settings: StaffSettings) {
  return useForm<StaffSettings>(settings, (v) => updateStaffSettings(serverId, v))
}

export function StaffScoring({ serverId, staff, allChannels, admin }: FeatureProps) {
  const form = useSettings(serverId, staff.settings)
  const { value, set } = form
  const disabled = form.pending || staff.locked || !admin
  const p = part(value, set, 'points', disabled)
  const vis = part(value, set, 'visibility', disabled)
  return (
    <div style={stack}>
      <PremiumNote staff={staff} />
      <Locked locked={staff.locked} />
      <Intro>
        Staff earn points for what they do. Their score is the points of the last days you choose here, and it decides who is promoted, who keeps their rank, and
        who wins the awards. Points are worked out when something happens, so changing them doesn&apos;t change what was already earned.
      </Intro>
      <Panel style={stack}>
        <Checkbox label="Staff management is on" checked={value.enabled} disabled={disabled} onChange={(e) => set({ enabled: e.target.checked })} />
        <Select label="The score counts the last" value={String(value.window)} disabled={disabled} options={[7, 14, 30, 60, 90].map((d) => ({ value: String(d), label: `${d} days` }))} onChange={(e) => set({ window: Number(e.target.value) })} />
      </Panel>
      <Panel style={stack}>
        <h3 style={title}>Points for</h3>
        <div style={columns(180)}>
          {POINT_FIELDS.map(([k, label]) => <Input key={k} label={label} type="number" step="0.1" {...p.number(k)} />)}
          <Input label="Seconds between messages that count" type="number" min={0} {...p.number('messageCooldown')} />
        </div>
        <h3 style={title}>Points for each case</h3>
        <div style={columns(160)}>
          {CASE_TYPE_KEYS.map((t) => (
            <Input key={t} label={CASE_TYPES[t]} type="number" step="0.1" value={value.points.cases[t]} disabled={disabled} onChange={(e) => p.set({ cases: { ...value.points.cases, [t]: Number(e.target.value) } })} />
          ))}
        </div>
      </Panel>
      <Panel style={stack}>
        <Rows title="Channels with their own points for messages" value={value.points.channels} onChange={(channels) => p.set({ channels })} blank={() => ({ channelId: '', points: 2 })} add="Add a channel" max={50} disabled={disabled}>
          {(c, f) => (
            <div style={columns(200)}>
              <Pick label="Channel" value={c.channelId} options={allChannels} onChange={(v) => f.set({ channelId: v })} disabled={disabled} none="Choose a channel" />
              <Input label="Points for a message there" type="number" step="0.1" min={0} {...f.number('points')} />
            </div>
          )}
        </Rows>
        <PickMany label="Messages here don't count" value={value.points.ignoredChannels} options={allChannels} disabled={disabled} onChange={(ignoredChannels) => p.set({ ignoredChannels })} />
      </Panel>
      <Panel style={stack}>
        <h3 style={title}>What staff see</h3>
        <div style={checks}>
          <Checkbox label="The staff leaderboard" {...vis.check('leaderboard')} />
          <Checkbox label="The profiles of other staff" {...vis.check('otherProfiles')} />
        </div>
        <PickMany label="Of their own counts" value={value.visibility.metrics} options={Object.entries(METRICS).map(([v, l]) => ({ value: v, label: l }))} disabled={disabled} onChange={(metrics) => vis.set({ metrics })} />
      </Panel>
      {!staff.locked && admin && <SaveRow label="Save scoring" form={form} />}
    </div>
  )
}

// ── automation ──────────────────────────────────────────────────────────────

function Quiz({ value, onChange, disabled }: { value: QuizQuestion[]; onChange: (v: QuizQuestion[]) => void; disabled: boolean }) {
  return (
    <Rows title="Quiz" value={value} onChange={onChange} blank={() => ({ question: '', options: ['', ''], answer: 0 })} add="Add a question" max={10} disabled={disabled}>
      {(q, f) => (
        <>
          <Input label="Question" maxLength={200} {...f.text('question')} />
          <Textarea label="Answers" hint="One on each line." rows={3} value={q.options.join('\n')} disabled={disabled} onChange={(e) => f.set({ options: e.target.value.split('\n') })} />
          <Select label="The right answer" value={String(q.answer)} disabled={disabled} options={q.options.map((o, i) => ({ value: String(i), label: o || `Answer ${i + 1}` }))} onChange={(e) => f.set({ answer: Number(e.target.value) })} />
        </>
      )}
    </Rows>
  )
}

export function StaffAutomation({ serverId, staff, channels, roles, admin, values }: FeatureProps) {
  const form = useSettings(serverId, staff.settings)
  const { value, set } = form
  const disabled = form.pending || staff.locked || !admin
  const pro = part(value, set, 'promotions', disabled)
  const quo = part(value, set, 'quotas', disabled)
  const aw = part(value, set, 'awards', disabled)
  const loa = part(value, set, 'loa', disabled)
  const sh = part(value, set, 'shifts', disabled)
  const rev = part(value, set, 'reviews', disabled)
  const on = part(value, set, 'onboarding', disabled)
  const saf = part(value, set, 'safety', disabled)
  const dig = part(value, set, 'digest', disabled)
  const mode = [{ value: 'off', label: 'Off' }, { value: 'suggest', label: 'Suggest, and an admin approves' }, { value: 'auto', label: 'By themselves, unless the role needs approval' }]
  const period = [{ value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }]
  return (
    <div style={stack}>
      <PremiumNote staff={staff} />
      <Locked locked={staff.locked} />
      <Intro>What staff management does by itself. Everything here can be turned off, and every message can be changed.</Intro>

      <Panel style={stack}>
        <h3 style={title}>Promotions and demotions</h3>
        <div style={columns()}>
          <Select label="Promotions" {...pro.choose('mode')} options={mode} />
          <Select label="Demotions" {...pro.choose('demotions')} options={mode} />
          <Pick label="Suggestions go to" {...pro.pick('channelId')} options={channels} none="Only the dashboard" />
          <Pick label="Announce them in" {...pro.pick('announceChannelId')} options={channels} none="Nowhere" />
          <Input label="Days before a denied suggestion comes back" type="number" min={0} max={365} {...pro.number('cooldownDays')} />
          <Input label="Days on a rank before a demotion" type="number" min={0} max={365} {...pro.number('graceDays')} />
        </div>
        <div style={checks}>
          <Checkbox label="Also tell them in a direct message" {...pro.check('dm')} />
          <Checkbox label="Keep the old role after a promotion" {...pro.check('keepOldRole')} />
        </div>
        <MessageEditor label="Promotion message" context="staffRank" values={values} {...pro.bind('promoteMessage')} />
        <MessageEditor label="Demotion message" context="staffRank" values={values} {...pro.bind('demoteMessage')} />
      </Panel>

      <Panel style={stack}>
        <h3 style={title}>Quotas</h3>
        <p style={text}>What each role has to do every period is set on the role, in Roles &amp; ladder.</p>
        <Checkbox label="On" {...quo.check('enabled')} />
        <div style={columns()}>
          <Select label="Each" {...quo.choose('period')} options={period} />
          <Input label="Remind this many days before the end" hint="0 never reminds." type="number" min={0} max={27} {...quo.number('remindDays')} />
        </div>
        <MessageEditor label="Reminder" context="staffQuota" values={values} {...quo.bind('reminder')} />
      </Panel>

      <Panel style={stack}>
        <h3 style={title}>Staff member of the week or month</h3>
        <Checkbox label="On" {...aw.check('enabled')} />
        <div style={columns()}>
          <Select label="Each" {...aw.choose('period')} options={period} />
          <Pick label="Announce in" {...aw.pick('channelId')} options={channels} none="Nowhere" />
          <Pick label="Give the winner" {...aw.pick('roleId')} options={roles} none="No role" />
        </div>
        <Checkbox label="Badges for milestones, like 100 cases" {...aw.check('badges')} />
        <MessageEditor label="Announcement" context="staffAward" values={values} {...aw.bind('message')} />
      </Panel>

      <Panel style={stack}>
        <h3 style={title}>Leave of absence</h3>
        <p style={text}>Staff go on leave with /staff loa. Their minimum and quota don&apos;t count while they are away.</p>
        <Checkbox label="On" {...loa.check('enabled')} />
        <div style={columns()}>
          <Input label="Longest leave (days)" type="number" min={1} max={365} {...loa.number('maxDays')} />
          <Pick label="Give them while away" {...loa.pick('roleId')} options={roles} none="No role" />
        </div>
        <Checkbox label="Leave needs approval" hint="Asked where promotions are suggested." {...loa.check('needsApproval')} />
      </Panel>

      <Panel style={stack}>
        <h3 style={title}>Shifts</h3>
        <p style={text}>Staff go on duty with /staff clockin, and off with /staff clockout.</p>
        <Checkbox label="On" {...sh.check('enabled')} />
        <div style={columns()}>
          <Pick label="Give them while on duty" {...sh.pick('roleId')} options={roles} none="No role" />
          <Input label="End a shift after this many idle minutes" hint="0 never." type="number" min={0} max={1440} {...sh.number('idleMinutes')} />
        </div>
        <Checkbox label="Ping staff on duty in new tickets" {...sh.check('ticketPing')} />
      </Panel>

      <Panel style={stack}>
        <h3 style={title}>Reviews</h3>
        <div style={checks}>
          <Checkbox label="On" {...rev.check('enabled')} />
          <Checkbox label="Staff may review each other" {...rev.check('peers')} />
          <Checkbox label="Members rate the help when their ticket closes" {...rev.check('tickets')} />
        </div>
      </Panel>

      <Panel style={stack}>
        <h3 style={title}>Onboarding</h3>
        <p style={text}>When someone gets a staff role, they get a direct message with a checklist and a quiz. Until they finish, they may only do what probation allows.</p>
        <Checkbox label="On" {...on.check('enabled')} />
        <Textarea label="Checklist" hint="One item on each line." rows={4} value={value.onboarding.checklist.join('\n')} disabled={disabled} onChange={(e) => on.set({ checklist: e.target.value.split('\n') })} />
        <Quiz value={value.onboarding.quiz} onChange={(quiz) => on.set({ quiz })} disabled={disabled} />
        <div style={columns()}>
          <Input label="Days of probation after it" type="number" min={0} max={365} {...on.number('probationDays')} />
        </div>
        <PickMany label="During onboarding and probation they may" value={value.onboarding.probationPermissions} options={PERMISSION_OPTIONS} disabled={disabled} onChange={(v) => on.set({ probationPermissions: v as StaffPermission[] })} />
        <MessageEditor label="Welcome message" context="staffWelcome" values={values} {...on.bind('message')} />
      </Panel>

      <Panel style={stack}>
        <h3 style={title}>Safety</h3>
        <div style={columns()}>
          <Input label="Most bans and kicks one staff member may do in an hour" hint="0 for no limit." type="number" min={0} max={100} {...saf.number('banLimit')} />
          <Pick label="Tell admins in" {...saf.pick('alertChannelId')} options={channels} none="Nowhere" />
        </div>
        <Checkbox label="A permanent ban needs a second staff member to approve it" {...saf.check('twoPersonBans')} />
      </Panel>

      <Panel style={stack}>
        <h3 style={title}>Logs and reports</h3>
        <div style={columns()}>
          <Pick label="Log everything that happens to staff in" value={value.logChannelId ?? ''} options={channels} none="Nowhere" disabled={disabled} onChange={(v) => set({ logChannelId: v || null })} />
          <Pick label="Weekly digest in" {...dig.pick('channelId')} options={channels} none="Nowhere" />
          <Input label="Webhook" hint="Gets a JSON post for promotions, demotions and awards." placeholder="https://…" value={value.webhookUrl} disabled={disabled} onChange={(e) => set({ webhookUrl: e.target.value })} />
        </div>
        <Checkbox label="Post the weekly digest" {...dig.check('enabled')} />
      </Panel>

      {!staff.locked && admin && <SaveRow label="Save automation" form={form} />}
    </div>
  )
}

// ── tasks ───────────────────────────────────────────────────────────────────

function TaskForm({ serverId, task, roles, close }: { serverId: string; task: TaskView | null; roles: Option[]; close: () => void }) {
  const form = useForm(
    { title: task?.title ?? '', description: task?.description ?? '', userId: task?.userId ?? '', roleId: task?.roleId ?? '', dueAt: task?.dueAt?.slice(0, 16) ?? '' },
    (v) => saveTask(serverId, task?.id ?? null, { ...v, dueAt: v.dueAt ? new Date(v.dueAt).toISOString() : '' }),
    close,
  )
  return (
    <Panel style={stack}>
      <div style={columns()}>
        <Input label="Task" maxLength={100} {...form.text('title')} />
        <Pick label="For everyone with" {...form.pick('roleId')} options={roles} none="All staff" />
        <Input label="Or only for (user ID)" placeholder="123456789012345678" {...form.text('userId')} />
        <Input label="Due" type="datetime-local" {...form.text('dueAt')} />
      </div>
      <Textarea label="What to do" rows={2} maxLength={1000} {...form.text('description')} />
      <SaveRow label="Save task" form={form} />
    </Panel>
  )
}

export function StaffTasks({ serverId, staff, allRoles }: FeatureProps) {
  const [editing, setEditing] = useState<TaskView | 'new' | null>(null)
  const { pending, result, run } = useAction()
  const names = new Map(staff.rows.map((r) => [r.userId, r.name]))
  return (
    <div style={stack}>
      <PremiumNote staff={staff} />
      <Intro>Tasks for staff. They see theirs in the dashboard and with /staff tasks, and mark them as done. Each one gives the points for a task.</Intro>
      {editing ? (
        <TaskForm serverId={serverId} task={editing === 'new' ? null : editing} roles={allRoles} close={() => setEditing(null)} />
      ) : (
        <div><Button size="sm" onClick={() => setEditing('new')}>Add a task</Button></div>
      )}
      {staff.tasks.length === 0 ? <EmptyState>No tasks yet.</EmptyState> : staff.tasks.map((t) => (
        <Panel key={t.id} style={row}>
          <Entry name={`#${t.id} ${t.title}`}>
            {t.userId ? `For ${names.get(t.userId) ?? t.userId}` : t.roleId ? `For ${allRoles.find((r) => r.value === t.roleId)?.label ?? 'a deleted role'}` : 'For all staff'}
            {t.dueAt && ` · due ${when(t.dueAt)}`} · done by {t.doneBy.length}
          </Entry>
          {t.doneBy.length > 0 && <Badge variant="outline">{t.doneBy.map((id) => names.get(id) ?? 'former staff').slice(0, 5).join(', ')}</Badge>}
          <Button size="sm" variant="ghost" disabled={pending} onClick={() => setEditing(t)}>Edit</Button>
          <SureButton sure="Really delete?" disabled={pending} onClick={() => run(() => deleteTask(serverId, t.id))}>Delete</SureButton>
        </Panel>
      ))}
      <Status result={result} done="Deleted" />
    </div>
  )
}
