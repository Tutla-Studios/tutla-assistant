'use client'

import { useState, type ReactNode } from 'react'
import { Avatar, Badge, Breadcrumbs, Button, EmptyState, Input, Note, PageHeader, Panel, StatCard, Textarea } from '@tutla/design'
import { ServerIcon } from '@/website/dashboard/server-icon'
import { Entry, SureButton, when } from '@/website/dashboard/fields'
import type { FeatureProps } from '@/website/dashboard/tab'
import { Intro } from '@/website/dashboard/tab'
import { columns, row, stack, Status, text, title, useAction, type Option } from '@/website/dashboard/ui'
import { answerSuggestion, endLeave, exportStaff, loadStaffProfile, markTaskDone, resetStaffStats, saveAdminNotes } from './actions'
import { EVENT_TEXT } from './labels'
import { STAFF_PERMISSIONS } from './permissions'
import { METRICS, QUOTA_METRICS, type StaffData, type StaffProfile, type StaffRow, type TaskView } from './types'

const roleName = (roles: Option[], id: string | null) => (id ? roles.find((r) => r.value === id)?.label ?? '@deleted role' : 'No rank')

/** When the server hasn't activated premium, nothing of staff management runs. */
export function PremiumNote({ staff }: { staff: StaffData }) {
  if (staff.premium) return null
  return (
    <Note tone="warning">
      Staff management is part of Tutla Premium for servers. You can set it up now, but it only starts once an administrator with premium
      activates it for this server in Settings.
    </Note>
  )
}

/** A bar from 0 to `max`. */
function Bar({ value, max, label }: { value: number; max: number; label: string }) {
  const share = max > 0 ? Math.min(1, Math.max(0, value / max)) : 1
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <div style={{ ...row, justifyContent: 'space-between', gap: 8 }}>
        <span style={text}>{label}</span>
        <span style={{ ...text, fontWeight: 700 }}>{Math.min(value, max).toLocaleString('en')} / {max.toLocaleString('en')}</span>
      </div>
      <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={Math.min(value, max)} style={{ height: 8, borderRadius: 8, background: 'var(--surface-2, #2a2622)', overflow: 'hidden' }}>
        <div style={{ width: `${share * 100}%`, height: '100%', background: share >= 1 ? 'var(--state-success-text, #4caf7d)' : 'var(--accent, #cdb17f)' }} />
      </div>
    </div>
  )
}

/** Points per day, as small bars. */
function Daily({ days }: { days: StaffProfile['daily'] }) {
  const max = Math.max(1, ...days.map((d) => d.points))
  return (
    <div aria-label="Points per day" style={{ display: 'flex', alignItems: 'flex-end', gap: 2, height: 60 }}>
      {days.map((d) => (
        <div key={d.day} title={`${d.day}: ${d.points} points`} style={{ flex: 1, minWidth: 2, height: `${Math.max(2, (Math.max(0, d.points) / max) * 100)}%`, background: d.points > 0 ? 'var(--accent, #cdb17f)' : 'var(--border-1, #3a342e)', borderRadius: 2 }} />
      ))}
    </div>
  )
}

function Trend({ now, before }: { now: number; before: number }) {
  if (now === before) return <span style={text}>±0</span>
  const up = now > before
  return <span style={{ ...text, color: up ? 'var(--state-success-text)' : 'var(--state-error-text)' }}>{up ? '▲' : '▼'} {Math.abs(Math.round((now - before) * 10) / 10)}</span>
}

function StatusBadges({ r }: { r: Pick<StaffRow, 'atRisk' | 'onLoa' | 'onDuty' | 'onProbation'> }) {
  return (
    <>
      {r.atRisk && <Badge tone="error" variant="outline">Below minimum</Badge>}
      {r.onLoa && <Badge tone="muted" variant="outline">On leave</Badge>}
      {r.onDuty && <Badge tone="success" variant="outline">On duty</Badge>}
      {r.onProbation && <Badge tone="warning" variant="outline">Probation</Badge>}
    </>
  )
}

/** All about one staff member. */
export function ProfileView({ p, roles, admin, serverId, shownMetrics, onBack }: { p: StaffProfile; roles: Option[]; admin: boolean; serverId: string; shownMetrics: string[]; onBack?: () => void }) {
  const [notes, setNotes] = useState(p.adminNotes ?? '')
  const { pending, result, run } = useAction()
  const counts = Object.entries(p.counts).filter(([k]) => admin || shownMetrics.includes(k))
  return (
    <div style={stack}>
      {onBack && <div><Button size="sm" variant="ghost" onClick={onBack}>← All staff</Button></div>}
      <Panel style={{ ...row, gap: 16 }}>
        <Avatar name={p.name} src={p.avatarUrl} size={56} />
        <Entry name={p.name} minWidth={160}>{roleName(roles, p.rankRoleId)} · on the staff since {new Date(p.since).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}</Entry>
        <StatusBadges r={p} />
      </Panel>
      <div style={columns(150)}>
        <StatCard label="points" value={p.points.toLocaleString('en')} />
        <StatCard label="before" value={<>{p.previous.toLocaleString('en')} <Trend now={p.points} before={p.previous} /></>} />
        <StatCard label="rating" value={p.rating === null ? '-' : `${p.rating} ★`} />
        <StatCard label="badges" value={String(p.badges.length)} />
      </div>
      <Panel style={stack}>
        <h3 style={title}>Progress</h3>
        {p.progress.keep && <Bar label={`To keep ${roleName(roles, p.progress.keep.roleId)}`} value={p.points} max={p.progress.keep.needed} />}
        {p.progress.next.map((n) => <Bar key={n.roleId} label={`To reach ${roleName(roles, n.roleId)}`} value={p.points} max={n.needed} />)}
        {!p.progress.keep && !p.progress.next.length && <p style={text}>Their rank has no minimum, and there is nothing after it on the ladder.</p>}
        {p.progress.quota.length > 0 && (
          <>
            <h3 style={title}>Quota{p.progress.quotaPeriod && ` until ${new Date(p.progress.quotaPeriod.end).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`}</h3>
            {p.progress.quota.map((q) => <Bar key={q.metric} label={QUOTA_METRICS[q.metric] ?? q.metric} value={q.done} max={q.needed} />)}
          </>
        )}
        <h3 style={title}>Points per day</h3>
        <Daily days={p.daily} />
      </Panel>
      {counts.length > 0 && (
        <Panel style={stack}>
          <h3 style={title}>What they did</h3>
          <div style={columns(180)}>
            {counts.map(([k, v]) => <StatCard key={k} label={(METRICS[k] ?? k).toLowerCase()} value={v.toLocaleString('en')} />)}
          </div>
        </Panel>
      )}
      {p.badges.length > 0 && (
        <Panel style={{ ...row, gap: 8 }}>
          {p.badges.map((b) => <span key={b.id} title={b.description}><Badge>{b.label}</Badge></span>)}
        </Panel>
      )}
      {p.loaUntil && (
        <Note>
          On leave until {new Date(p.loaUntil).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}{p.loaReason && `: ${p.loaReason}`}.{' '}
          {admin && <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(() => endLeave(serverId, p.userId))}>End the leave</Button>}
        </Note>
      )}
      {admin && (
        <Panel style={stack}>
          <Textarea label="Notes for admins" hint="Only people who manage the server see these." rows={3} value={notes} maxLength={4000} disabled={pending} onChange={(e) => setNotes(e.target.value)} />
          <div style={row}>
            <Button size="sm" disabled={pending || notes === (p.adminNotes ?? '')} onClick={() => run(() => saveAdminNotes(serverId, p.userId, notes))}>Save notes</Button>
            <Status result={result} />
          </div>
        </Panel>
      )}
      {p.reviews.length > 0 && (
        <Panel style={stack}>
          <h3 style={title}>Reviews</h3>
          {p.reviews.map((r, i) => <p key={i} style={text}>{'★'.repeat(r.rating)}{'☆'.repeat(5 - r.rating)} · {r.source}{r.comment && `: ${r.comment}`} · {when(r.createdAt)}</p>)}
        </Panel>
      )}
      <Panel style={stack}>
        <h3 style={title}>History</h3>
        {p.events.length ? p.events.map((e) => <p key={e.id} style={text}>{when(e.createdAt)} · {EVENT_TEXT(e.kind, e.data)}</p>) : <p style={text}>Nothing yet.</p>}
      </Panel>
      <Panel style={stack}>
        <h3 style={title}>What they may do</h3>
        <p style={text}>{p.permissions.map((x) => STAFF_PERMISSIONS[x]).join(', ') || 'Nothing'}</p>
      </Panel>
    </div>
  )
}

function useProfile(serverId: string) {
  const [profile, setProfile] = useState<StaffProfile | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const open = async (userId: string) => {
    setLoading(true)
    setError(null)
    const r = await loadStaffProfile(serverId, userId).catch(() => ({ ok: false as const, error: 'Could not reach the server.' }))
    setLoading(false)
    if (!r.ok) return setError(r.error)
    if (!r.data) return setError('They are no longer on the staff.')
    setProfile(r.data)
  }
  return { profile, error, loading, open, close: () => setProfile(null) }
}

function download(name: string, csv: string) {
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  URL.revokeObjectURL(url)
}

function Suggestions({ staff, serverId, roles }: { staff: StaffData; serverId: string; roles: Option[] }) {
  const { pending, result, run } = useAction()
  if (!staff.suggestions.length) return null
  return (
    <Panel style={stack}>
      <h3 style={title}>Waiting for an answer</h3>
      {staff.suggestions.map((s) => (
        <div key={s.id} style={row}>
          <Entry name={`${s.kind === 'promote' ? 'Promote' : 'Demote'} ${s.name}`}>
            {roleName(roles, s.fromRoleId)} → {s.toRoleIds.map((id) => roleName(roles, id)).join(' or ') || 'no rank'} · {s.points} points
          </Entry>
          {(s.toRoleIds.length ? s.toRoleIds : [null]).map((id) => (
            <Button key={id ?? 'none'} size="sm" disabled={pending} onClick={() => run(() => answerSuggestion(serverId, s.id, true, id))}>
              Approve{s.toRoleIds.length > 1 && id ? `: ${roleName(roles, id)}` : ''}
            </Button>
          ))}
          <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(() => answerSuggestion(serverId, s.id, false, null))}>Deny</Button>
        </div>
      ))}
      <Status result={result} done="Answered" />
    </Panel>
  )
}

/** The staff overview, for people who manage the server. */
export function StaffOverview({ serverId, staff, allRoles, admin }: FeatureProps) {
  const { profile, error, loading, open, close } = useProfile(serverId)
  const [search, setSearch] = useState('')
  const [confirm, setConfirm] = useState('')
  const { pending, result, run } = useAction()
  if (profile) return <ProfileView p={profile} roles={allRoles} admin={admin} serverId={serverId} shownMetrics={Object.keys(METRICS)} onBack={close} />
  const rows = staff.rows.filter((r) => r.name.toLowerCase().includes(search.toLowerCase()))
  const atRisk = staff.rows.filter((r) => r.atRisk).length
  const total = staff.rows.reduce((n, r) => n + r.points, 0)
  return (
    <div style={stack}>
      <PremiumNote staff={staff} />
      <Intro>
        How every staff member is doing in the last {staff.settings.window} days: their points, their rank on the ladder, and who is below the minimum to keep it.
        Choose someone to see everything about them.
      </Intro>
      {!staff.settings.enabled && <Note>Staff management is off. Turn it on in Scoring.</Note>}
      <div style={columns(150)}>
        <StatCard label="staff" value={String(staff.rows.length)} />
        <StatCard label="points together" value={Math.round(total).toLocaleString('en')} />
        <StatCard label="below minimum" value={String(atRisk)} />
        <StatCard label="on leave" value={String(staff.rows.filter((r) => r.onLoa).length)} />
      </div>
      <Suggestions staff={staff} serverId={serverId} roles={allRoles} />
      <Panel style={stack}>
        <div style={row}>
          <Input aria-label="Search staff" placeholder="Search staff" value={search} onChange={(e) => setSearch(e.target.value)} style={{ flex: '1 1 200px' }} />
          <Button size="sm" variant="ghost" onClick={async () => {
            const r = await exportStaff(serverId)
            if (r.ok) download('staff.csv', r.data)
          }}>Export as CSV</Button>
        </div>
        {error && <p role="alert" style={{ ...text, color: 'var(--state-error-text)' }}>{error}</p>}
        {rows.length === 0 ? (
          <EmptyState>{staff.rows.length ? 'Nobody with that name.' : 'Nobody is on the staff yet. Add staff roles in Roles & ladder.'}</EmptyState>
        ) : (
          rows.map((r, i) => (
            <button
              key={r.userId}
              type="button"
              disabled={loading}
              onClick={() => open(r.userId)}
              style={{ ...row, padding: '10px 12px', border: '1px solid var(--border-1)', borderRadius: 'var(--radius-md)', background: 'transparent', color: 'inherit', textAlign: 'left', cursor: 'pointer' }}
            >
              <span style={{ ...text, width: 24, fontWeight: 700 }}>{i + 1}</span>
              <Avatar name={r.name} src={r.avatarUrl} size={32} />
              <Entry name={r.name}>{roleName(allRoles, r.rankRoleId)}</Entry>
              <StatusBadges r={r} />
              <span style={{ ...title, fontSize: '0.9rem' }}>{r.points.toLocaleString('en')}</span>
              <Trend now={r.points} before={r.previous} />
            </button>
          ))
        )}
      </Panel>
      {admin && !staff.locked && (
        <Panel style={stack}>
          <h3 style={title}>Start over</h3>
          <p style={text}>Clears every staff member&apos;s points and counts. Their roles, leave, reviews and history stay.</p>
          <div style={row}>
            <Input aria-label='Type "reset"' placeholder='Type "reset"' value={confirm} onChange={(e) => setConfirm(e.target.value)} />
            <SureButton sure="Really clear all stats?" disabled={pending || confirm !== 'reset'} onClick={() => run(() => resetStaffStats(serverId, confirm))}>Clear all stats</SureButton>
            <Status result={result} />
          </div>
        </Panel>
      )}
    </div>
  )
}

function TaskList({ tasks, serverId, viewerId }: { tasks: TaskView[]; serverId: string; viewerId: string }) {
  const { pending, result, run } = useAction()
  if (!tasks.length) return <p style={text}>You have no tasks.</p>
  return (
    <>
      {tasks.map((t) => {
        const done = t.doneBy.includes(viewerId)
        return (
          <div key={t.id} style={row}>
            <Entry name={`${done ? '✅' : '⬜'} ${t.title}`}>{t.description}{t.dueAt && ` · due ${when(t.dueAt)}`}</Entry>
            {!done && <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(() => markTaskDone(serverId, t.id, viewerId))}>Done</Button>}
          </div>
        )
      })}
      <Status result={result} done="Marked as done" />
    </>
  )
}

/** What a staff member who doesn't manage the server sees when they open it. */
export function StaffHome({ server, profile, roles, tasks, leaderboard, permissions, shownMetrics, tabs }: {
  server: { id: string; name: string; icon: string | null }
  profile: StaffProfile | null
  roles: Option[]
  tasks: TaskView[]
  /** Null when the server doesn't show it to staff. */
  leaderboard: StaffRow[] | null
  /** What they may do, as labels. */
  permissions: string[]
  shownMetrics: string[]
  /** More of the staff pages they may use, such as cases. */
  tabs?: { id: string; label: string; content: ReactNode }[]
}) {
  const [tab, setTab] = useState('me')
  const items = [{ id: 'me', label: 'My progress' }, ...(leaderboard ? [{ id: 'board', label: 'Leaderboard' }] : []), ...(tabs ?? []).map((t) => ({ id: t.id, label: t.label }))]
  const viewerId = profile?.userId ?? ''
  return (
    <>
      <Breadcrumbs items={[{ label: 'Dashboard', href: '/dashboard' }, { label: server.name }]} style={{ marginBottom: 20 }} />
      <PageHeader
        icon={<ServerIcon name={server.name} src={server.icon} size={60} />}
        title={server.name}
        description="Your staff overview"
        actions={profile?.roleIds.map((r) => <Badge key={r} variant="outline">{roleName(roles, r)}</Badge>)}
      />
      <div style={{ ...row, gap: 8, marginBottom: 16 }} role="tablist">
        {items.map((t) => (
          <Button key={t.id} role="tab" aria-selected={tab === t.id} size="sm" variant={tab === t.id ? undefined : 'ghost'} onClick={() => setTab(t.id)}>{t.label}</Button>
        ))}
      </div>
      {tab === 'me' && (
        <div style={stack}>
          {profile ? (
            <ProfileView p={profile} roles={roles} admin={false} serverId={server.id} shownMetrics={shownMetrics} />
          ) : (
            <EmptyState>Staff management isn&apos;t running in this server yet.</EmptyState>
          )}
          <Panel style={stack}>
            <h3 style={title}>Your tasks</h3>
            <TaskList tasks={tasks} serverId={server.id} viewerId={viewerId} />
          </Panel>
          {!profile && (
            <Panel style={stack}>
              <h3 style={title}>What you can do</h3>
              <p style={text}>{permissions.join(', ') || 'Your staff roles don\'t give you any permissions yet.'}</p>
            </Panel>
          )}
        </div>
      )}
      {tab === 'board' && leaderboard && (
        <Panel style={stack}>
          {leaderboard.map((r, i) => (
            <div key={r.userId} style={row}>
              <span style={{ ...text, width: 24, fontWeight: 700 }}>{i + 1}</span>
              <Avatar name={r.name} src={r.avatarUrl} size={28} />
              <Entry name={r.name + (r.userId === viewerId ? ' (you)' : '')}>{roleName(roles, r.rankRoleId)}</Entry>
              <span style={title}>{r.points.toLocaleString('en')}</span>
            </div>
          ))}
        </Panel>
      )}
      {tabs?.map((t) => tab === t.id && <div key={t.id}>{t.content}</div>)}
    </>
  )
}
