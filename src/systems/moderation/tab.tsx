'use client'

import { useCallback, useEffect, useState } from 'react'
import { Badge, Button, Checkbox, EmptyState, Input, Note, Panel, Select } from '@tutla/design'
import { Duration, Entry, Rows, SaveRow, SureButton, when, Words } from '@/website/dashboard/fields'
import { fieldsOf, useForm, type Fields } from '@/website/dashboard/form'
import { MessageEditor } from '@/website/dashboard/message-editor'
import { Intro, type FeatureProps } from '@/website/dashboard/tab'
import { checks, columns, fieldLabel, Pick, PickMany, row, stack, Status, text, title, useAction, type Option } from '@/website/dashboard/ui'
import { exportCases, findCases, pardonCase, removeCase, setCaseDuration, setCaseReason, updateCommandRules, updateModSettings } from './actions'
import { AUTOMOD_MODULES, CASE_TYPE_KEYS, CASE_TYPES, spellDuration, type AutomodActions, type AutomodModule, type CaseQuery, type CaseView, type CommandRuleView, type DmKind, type ModSettings } from './types'

const DM_KINDS: DmKind[] = ['warn', 'mute', 'unmute', 'kick', 'softban', 'tempban', 'ban', 'unban']
const STATUS: Record<CaseView['status'], string> = { active: 'Active', expired: 'Over', pardoned: 'Pardoned', pending: 'Waiting for approval', denied: 'Denied' }

function download(name: string, csv: string) {
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  URL.revokeObjectURL(url)
}

function part<T, K extends keyof T>(value: T, set: (c: Partial<T>) => void, key: K, disabled: boolean): Fields<T[K]> {
  return fieldsOf(value[key], (c) => set({ [key]: { ...value[key], ...c } } as Partial<T>), disabled)
}

// ── cases ───────────────────────────────────────────────────────────────────

function CaseCard({ c, serverId, may, onChanged }: { c: CaseView; serverId: string; may: CasePowers; onChanged: () => void }) {
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState(c.reason)
  const [pardonWhy, setPardonWhy] = useState('')
  const [length, setLength] = useState(Math.round((c.duration ?? 3600) / 60))
  const { pending, result, run } = useAction()
  const act = (f: () => ReturnType<typeof pardonCase>) => run(async () => {
    const r = await f()
    if (r.ok) onChanged()
    return r
  })
  return (
    <Panel style={stack}>
      <div style={row}>
        <span style={{ ...title, minWidth: 56 }}>#{c.number}</span>
        <Badge variant={c.type === 'ban' || c.type === 'tempban' || c.type === 'kick' || c.type === 'softban' ? undefined : 'outline'}>{CASE_TYPES[c.type]}</Badge>
        <Entry name={`${c.userName}`} minWidth={160}>{c.userId}</Entry>
        <span style={{ ...text, flex: 1, minWidth: 160 }}>{c.reason || <i>No reason</i>}</span>
        <span style={text}>by {c.moderatorName}{c.auto ? ` (${c.auto === 'rule' ? 'rule' : c.auto === 'manual' ? 'in Discord' : c.auto.replace('automod:', 'automod: ')})` : ''}</span>
        <span style={text}>{when(c.createdAt)}</span>
        {c.status !== 'active' && <Badge variant="outline">{STATUS[c.status]}</Badge>}
        {c.appealStatus === 'open' && <Badge>Appealed</Badge>}
        <Button size="sm" variant="ghost" onClick={() => setOpen(!open)}>{open ? 'Close' : 'Open'}</Button>
      </div>
      {open && (
        <div style={stack}>
          <div style={columns(200)}>
            {c.duration && <div><div style={fieldLabel}>Length</div><p style={text}>{spellDuration(c.duration)}</p></div>}
            {c.expiresAt && <div><div style={fieldLabel}>Ends</div><p style={text}>{when(c.expiresAt)}</p></div>}
            {c.pardonedBy && <div><div style={fieldLabel}>Pardoned</div><p style={text}>{c.pardonReason || 'No reason'}</p></div>}
          </div>
          {(c.evidence.content || c.evidence.messageUrl || c.evidence.attachments?.length) && (
            <div>
              <div style={fieldLabel}>Evidence</div>
              {c.evidence.content && <blockquote style={{ ...text, borderLeft: '3px solid var(--border-1)', paddingLeft: 10, margin: '6px 0', whiteSpace: 'pre-wrap' }}>{c.evidence.content}</blockquote>}
              {c.evidence.messageUrl && <a style={{ ...text, color: 'var(--text-gold)' }} href={c.evidence.messageUrl} target="_blank" rel="noreferrer">The message</a>}
              {c.evidence.attachments?.map((u) => <div key={u}><a style={{ ...text, color: 'var(--text-gold)' }} href={u} target="_blank" rel="noreferrer">{u.split('/').pop()?.split('?')[0]}</a></div>)}
            </div>
          )}
          {c.appeal && <div><div style={fieldLabel}>Appeal</div><p style={{ ...text, whiteSpace: 'pre-wrap' }}>{c.appeal}</p></div>}
          {may.editReason && (
            <div style={row}>
              <Input label="Reason" value={reason} maxLength={1000} disabled={pending} onChange={(e) => setReason(e.target.value)} style={{ minWidth: 280 }} />
              <Button size="sm" disabled={pending || reason === c.reason} onClick={() => act(() => setCaseReason(serverId, c.number, reason))}>Save reason</Button>
            </div>
          )}
          {may.extend && c.status === 'active' && ['mute', 'tempban', 'ban'].includes(c.type) && (
            <div style={row}>
              <Duration label="Length, from when it began" value={length} onChange={setLength} base="minute" units={['minute', 'hour', 'day']} disabled={pending} />
              <Button size="sm" disabled={pending} onClick={() => act(() => setCaseDuration(serverId, c.number, length * 60))}>Change length</Button>
            </div>
          )}
          {may.pardon && c.status !== 'pardoned' && (
            <div style={row}>
              <Input label="Why it is taken back" value={pardonWhy} maxLength={500} disabled={pending} onChange={(e) => setPardonWhy(e.target.value)} style={{ minWidth: 280 }} />
              <Button size="sm" disabled={pending} onClick={() => act(() => pardonCase(serverId, c.number, pardonWhy))}>Pardon</Button>
            </div>
          )}
          {may.delete && <div><SureButton sure="Really delete it for good?" disabled={pending} onClick={() => act(() => removeCase(serverId, c.number))}>Delete the case</SureButton></div>}
          <Status result={result} done="Done" />
        </div>
      )}
    </Panel>
  )
}

export interface CasePowers {
  pardon: boolean
  extend: boolean
  editReason: boolean
  delete: boolean
}

/** Searching cases, for admins and for staff. */
export function CasesBrowser({ serverId, may }: { serverId: string; may: CasePowers }) {
  const [query, setQuery] = useState<CaseQuery>({ page: 0 })
  const [typed, setTyped] = useState<CaseQuery>({})
  const [data, setData] = useState<{ cases: CaseView[]; total: number; limited: boolean } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  const load = useCallback(async (q: CaseQuery) => {
    setLoading(true)
    const r = await findCases(serverId, q)
    setLoading(false)
    if (r.ok) {
      setData(r.data)
      setError(null)
    } else setError(r.error)
  }, [serverId])

  useEffect(() => {
    // Loading the cases from the server is the point of this effect.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load(query)
  }, [load, query])

  const pages = data ? Math.max(1, Math.ceil(data.total / 25)) : 1
  const page = query.page ?? 0
  const set = (c: Partial<CaseQuery>) => setTyped({ ...typed, ...c })
  return (
    <div style={stack}>
      <Panel style={stack}>
        <div style={columns(170)}>
          <Input label="Member" placeholder="Name or ID" value={typed.user ?? ''} onChange={(e) => set({ user: e.target.value })} />
          <Input label="Moderator" placeholder="Name or ID" value={typed.moderator ?? ''} onChange={(e) => set({ moderator: e.target.value })} />
          <Select label="Type" value={typed.type ?? ''} options={[{ value: '', label: 'All' }, ...CASE_TYPE_KEYS.map((t) => ({ value: t, label: CASE_TYPES[t] }))]} onChange={(e) => set({ type: e.target.value as CaseQuery['type'] })} />
          <Select label="Status" value={typed.status ?? ''} options={[{ value: '', label: 'All' }, ...Object.entries(STATUS).map(([value, label]) => ({ value, label }))]} onChange={(e) => set({ status: e.target.value })} />
          <Input label="Reason has" value={typed.text ?? ''} onChange={(e) => set({ text: e.target.value })} />
          <Input label="From" type="date" value={typed.from ?? ''} onChange={(e) => set({ from: e.target.value })} />
          <Input label="To" type="date" value={typed.to ?? ''} onChange={(e) => set({ to: e.target.value ? `${e.target.value}T23:59:59Z` : '' })} />
        </div>
        <div style={row}>
          <Button size="sm" onClick={() => setQuery({ ...typed, page: 0 })}>Search</Button>
          <Button size="sm" variant="ghost" onClick={() => { setTyped({}); setQuery({ page: 0 }) }}>Clear</Button>
          <Button size="sm" variant="ghost" onClick={async () => { const r = await exportCases(serverId); if (r.ok) download('cases.csv', r.data); else setError(r.error) }}>Download as CSV</Button>
          {data && <span style={text}>{data.total.toLocaleString('en')} case{data.total === 1 ? '' : 's'}{data.limited ? ', only the ones you made' : ''}</span>}
        </div>
      </Panel>
      {error && <Note tone="error">{error}</Note>}
      {loading && !data && <p style={text}>Loading…</p>}
      {data && data.cases.length === 0 && <EmptyState>No cases found.</EmptyState>}
      {data?.cases.map((c) => <CaseCard key={c.id} c={c} serverId={serverId} may={may} onChanged={() => void load(query)} />)}
      {pages > 1 && (
        <div style={row}>
          <Button size="sm" variant="ghost" disabled={page === 0 || loading} onClick={() => setQuery({ ...query, page: page - 1 })}>Newer</Button>
          <span style={text}>Page {page + 1} of {pages}</span>
          <Button size="sm" variant="ghost" disabled={page + 1 >= pages || loading} onClick={() => setQuery({ ...query, page: page + 1 })}>Older</Button>
        </div>
      )}
    </div>
  )
}

function PremiumNote({ premium }: { premium: boolean }) {
  return premium ? null : <Note tone="warning">Automod needs Tutla Premium for this server. An admin with premium can turn it on in Settings.</Note>
}

export function ModCases({ serverId, admin, staff }: FeatureProps) {
  return (
    <div style={stack}>
      <Intro>Every warning, mute, kick, ban and note is a case with a number. Search them, open one to see its evidence, and pardon or change it.</Intro>
      <CasesBrowser serverId={serverId} may={{ pardon: true, extend: true, editReason: true, delete: admin }} />
    </div>
  )
}

// ── settings ────────────────────────────────────────────────────────────────

const PUNISH_OPTIONS = [{ value: 'mute', label: 'Mute' }, { value: 'kick', label: 'Kick' }, { value: 'softban', label: 'Softban' }, { value: 'tempban', label: 'Temporary ban' }, { value: 'ban', label: 'Ban' }]

function useModForm(serverId: string, settings: ModSettings) {
  return useForm<ModSettings>(settings, (v) => updateModSettings(serverId, v))
}

function Locked({ locked, admin }: { locked: boolean; admin: boolean }) {
  if (locked) return <Note tone="warning">Only the owner of the server can change these settings.</Note>
  if (!admin) return <Note>Only people who can manage the Discord server can change these settings.</Note>
  return null
}

export function ModSettingsTab({ serverId, moderation, staff, channels, roles, allRoles, admin, values }: FeatureProps) {
  const form = useModForm(serverId, moderation.settings)
  const { value, set } = form
  const disabled = form.pending || staff.locked || !admin
  const f = fieldsOf(value, set, disabled)
  const ap = part(value, set, 'appeals', disabled)
  const p = moderation.prefix
  return (
    <div style={stack}>
      <Locked locked={staff.locked} admin={admin} />
      <Intro>
        Moderation with cases, for /mod and for text commands like <code>{p}warn @member spam</code>. Reply to a message with <code>{p}warn</code> to warn its author,
        and the message is kept as evidence. Who may use the commands is set with staff roles, or else with Discord&apos;s own permissions.
      </Intro>
      <Panel style={stack}>
        <Checkbox label="Moderation is on" {...f.check('enabled')} />
        <div style={columns()}>
          <Pick label="Post cases in" {...f.pick('logChannelId')} options={channels} none="Nowhere" />
          <Pick label="Mute with this role (else a timeout, at most 28 days)" {...f.pick('muteRoleId')} options={roles} none="Use timeouts" />
          <Duration label="A mute without a length lasts" value={value.defaultMuteMinutes} onChange={(v) => set({ defaultMuteMinutes: v })} base="minute" units={['minute', 'hour', 'day']} disabled={disabled} />
          <Input label="Days a warning counts" hint="0: they always count." type="number" min={0} max={3650} {...f.number('warnExpiryDays')} />
          <Select label="Messages to delete when banning" value={String(value.deleteDays)} disabled={disabled} options={[0, 1, 2, 3, 7].map((d) => ({ value: String(d), label: d ? `The last ${d} day${d === 1 ? '' : 's'}` : 'None' }))} onChange={(e) => set({ deleteDays: Number(e.target.value) })} />
        </div>
        <PickMany label="Protected roles" hint="Members with these roles can't be punished with the bot." value={value.protectedRoleIds} options={allRoles} disabled={disabled} onChange={(protectedRoleIds) => set({ protectedRoleIds })} />
        <div style={checks}>
          <Checkbox label="A reason is needed" {...f.check('requireReason')} />
          <Checkbox label="Say in the channel what was done" {...f.check('publicReply')} />
          <Checkbox label="Delete the text command" {...f.check('deleteCommand')} />
          <Checkbox label="Make cases for what is done in Discord itself" hint="Bans, kicks and timeouts without the bot." {...f.check('trackManual')} />
        </div>
      </Panel>

      <Panel style={stack}>
        <Rows title="Punishment rules" value={value.rules} onChange={(rules) => set({ rules })} blank={() => ({ warnings: 3, withinDays: 30, action: 'mute' as const, duration: 60 })} add="Add a rule" max={20} disabled={disabled}>
          {(r, rf) => (
            <div style={columns(160)}>
              <Input label="Active warnings" type="number" min={1} max={100} {...rf.number('warnings')} />
              <Input label="Within days" hint="0: all of them." type="number" min={0} max={3650} {...rf.number('withinDays')} />
              <Select label="Then" {...rf.choose('action')} options={PUNISH_OPTIONS} />
              {(r.action === 'mute' || r.action === 'tempban') && <Duration label="For" value={r.duration} onChange={(duration) => rf.set({ duration })} base="minute" units={['minute', 'hour', 'day']} disabled={disabled} />}
            </div>
          )}
        </Rows>
      </Panel>

      <Panel style={stack}>
        <Rows title="Reasons by short name" value={value.reasons} onChange={(reasons) => set({ reasons })} blank={() => ({ name: '', text: '' })} add="Add a reason" max={50} disabled={disabled}>
          {(_, rf) => (
            <div style={columns(200)}>
              <Input label="Short name" hint={`${p}warn @member spam`} maxLength={30} {...rf.text('name')} />
              <Input label="Becomes" maxLength={500} {...rf.text('text')} />
            </div>
          )}
        </Rows>
      </Panel>

      <Panel style={stack}>
        <h3 style={title}>Messages to the member</h3>
        <div style={checks}>
          {DM_KINDS.map((k) => <Checkbox key={k} label={CASE_TYPES[k]} checked={value.dm[k]} disabled={disabled} onChange={(e) => set({ dm: { ...value.dm, [k]: e.target.checked } })} />)}
        </div>
        {DM_KINDS.filter((k) => value.dm[k]).map((k) => (
          <MessageEditor key={k} label={`When ${CASE_TYPES[k].toLowerCase()}`} context="modCase" values={values} value={value.messages[k]} disabled={disabled} onChange={(m) => set({ messages: { ...value.messages, [k]: m } })} />
        ))}
      </Panel>

      <Panel style={stack}>
        <h3 style={title}>Appeals</h3>
        <p style={text}>Members get a button in the message about their case, and staff who may pardon answer the appeal.</p>
        <Checkbox label="On" {...ap.check('enabled')} />
        <div style={columns()}>
          <Pick label="Appeals go to" {...ap.pick('channelId')} options={channels} none="Choose a channel" />
          <Input label="Hours between appeals of a case" type="number" min={0} max={8760} {...ap.number('cooldownHours')} />
          <Input label="Question" maxLength={45} {...ap.text('question')} />
        </div>
        <PickMany label="For" value={value.appeals.types} options={CASE_TYPE_KEYS.filter((t) => t !== 'note' && t !== 'unban' && t !== 'unmute').map((t) => ({ value: t, label: CASE_TYPES[t] }))} disabled={disabled} onChange={(types) => ap.set({ types: types as ModSettings['appeals']['types'] })} />
        <MessageEditor label="When accepted" context="modCase" values={values} {...ap.bind('accepted')} />
        <MessageEditor label="When denied" context="modCase" values={values} {...ap.bind('denied')} />
      </Panel>

      {!staff.locked && admin && <SaveRow label="Save moderation" form={form} />}
    </div>
  )
}

// ── automod ─────────────────────────────────────────────────────────────────

function Actions({ value, onChange, disabled }: { value: AutomodActions; onChange: (v: AutomodActions) => void; disabled: boolean }) {
  const a = fieldsOf(value, (c) => onChange({ ...value, ...c }), disabled)
  return (
    <div style={{ ...row, alignItems: 'end' }}>
      <div style={checks}>
        <Checkbox label="Delete it" {...a.check('delete')} />
        <Checkbox label="Tell them" {...a.check('notify')} />
        <Checkbox label="Warn" {...a.check('warn')} />
        <Checkbox label="Kick" {...a.check('kick')} />
        <Checkbox label="Ban" {...a.check('ban')} />
      </div>
      <Input label="Minutes of mute" hint="0: none" type="number" min={0} max={40320} {...a.number('mute')} />
    </div>
  )
}

function Module({ k, value, set, allRoles, allChannels, disabled, children }: { k: AutomodModule; value: ModSettings['automod']; set: (v: ModSettings['automod']) => void; allRoles: Option[]; allChannels: Option[]; disabled: boolean; children?: (f: Fields<ModSettings['automod'][AutomodModule]>) => React.ReactNode }) {
  const m = value[k]
  const f = fieldsOf(m, (c) => set({ ...value, [k]: { ...m, ...c } }), disabled)
  return (
    <Panel style={stack}>
      <div style={row}>
        <Checkbox label={AUTOMOD_MODULES[k].label} {...f.check('enabled')} />
        <span style={text}>{AUTOMOD_MODULES[k].description}</span>
      </div>
      {m.enabled && (
        <>
          {children?.(f)}
          <Actions value={m.actions} onChange={(actions) => f.set({ actions })} disabled={disabled} />
          <details>
            <summary style={fieldLabel}>Not for</summary>
            <div style={{ ...columns(), marginTop: 10 }}>
              <PickMany label="Roles" value={m.exemptRoles} options={allRoles} disabled={disabled} onChange={(exemptRoles) => f.set({ exemptRoles })} />
              <PickMany label="Channels" value={m.exemptChannels} options={allChannels} disabled={disabled} onChange={(exemptChannels) => f.set({ exemptChannels })} />
            </div>
          </details>
        </>
      )}
    </Panel>
  )
}

export function AutomodTab({ serverId, moderation, staff, channels, allRoles, allChannels, admin }: FeatureProps) {
  const form = useModForm(serverId, moderation.settings)
  const { value, set } = form
  const disabled = form.pending || staff.locked || !admin
  const a = value.automod
  const setA = (automod: ModSettings['automod']) => set({ automod })
  /** A number of a module, like the seconds of spam. */
  const num = <K extends AutomodModule>(k: K, key: keyof ModSettings['automod'][K] & string, label: string, min: number, max: number) => (
    <Input label={label} type="number" min={min} max={max} disabled={disabled} value={Number(a[k][key])} onChange={(e) => setA({ ...a, [k]: { ...a[k], [key]: Number(e.target.value) } })} />
  )
  const common = { value: a, set: setA, allRoles, allChannels, disabled }
  const setPart = (c: Partial<ModSettings['automod']>) => setA({ ...a, ...c })
  const raid = part(a, setPart, 'raid', disabled)
  const disc = part(a, setPart, 'discord', disabled)
  const esc = part(a, setPart, 'escalate', disabled)
  return (
    <div style={stack}>
      <PremiumNote premium={staff.premium} />
      <Locked locked={staff.locked} admin={admin} />
      <Intro>Automod looks at every message, except those of staff and people who may manage messages. What it catches becomes a case, and counts for the punishment rules.</Intro>
      {!value.enabled && <Note tone="warning">Moderation is off. Turn it on in Moderation settings for automod to work.</Note>}
      <Module k="spam" {...common}>{() => <div style={columns(160)}>{num('spam', 'messages', 'Messages', 2, 50)}{num('spam', 'seconds', 'In seconds', 1, 120)}</div>}</Module>
      <Module k="duplicates" {...common}>{() => <div style={columns(160)}>{num('duplicates', 'count', 'Times the same', 2, 20)}{num('duplicates', 'seconds', 'In seconds', 5, 600)}</div>}</Module>
      <Module k="caps" {...common}>{() => <div style={columns(160)}>{num('caps', 'percent', 'Percent capitals', 30, 100)}{num('caps', 'minLength', 'For messages with at least letters', 3, 500)}</div>}</Module>
      <Module k="mentions" {...common}>{() => <div style={columns(160)}>{num('mentions', 'max', 'Most mentions', 1, 50)}</div>}</Module>
      <Module k="emojis" {...common}>{() => <div style={columns(160)}>{num('emojis', 'max', 'Most emojis', 1, 100)}</div>}</Module>
      <Module k="newlines" {...common}>{() => <div style={columns(160)}>{num('newlines', 'max', 'Most lines', 2, 200)}</div>}</Module>
      <Module k="attachments" {...common}>{() => <div style={columns(160)}>{num('attachments', 'max', 'Most files', 1, 50)}{num('attachments', 'seconds', 'In seconds', 1, 600)}</div>}</Module>
      <Module k="invites" {...common}>{() => <Checkbox label="Invites to this server are allowed" checked={a.invites.allowOwn} disabled={disabled} onChange={(e) => setA({ ...a, invites: { ...a.invites, allowOwn: e.target.checked } })} />}</Module>
      <Module k="links" {...common}>
        {() => (
          <>
            <Select label="Which links" value={a.links.mode} disabled={disabled} options={[{ value: 'block', label: 'Block these websites (all when empty)' }, { value: 'allow', label: 'Only allow these websites' }]} onChange={(e) => setA({ ...a, links: { ...a.links, mode: e.target.value as 'block' | 'allow' } })} />
            <Words label="Websites" hint="Like example.com. Also blocks their subdomains." value={a.links.domains} disabled={disabled} onChange={(domains) => setA({ ...a, links: { ...a.links, domains } })} />
          </>
        )}
      </Module>
      <Module k="zalgo" {...common} />
      <Module k="words" {...common}>{() => <Words label="Words and phrases" hint="Whole words, in any case, also with accents." value={a.words.words} disabled={disabled} onChange={(words) => setA({ ...a, words: { ...a.words, words } })} />}</Module>

      <Panel style={stack}>
        <div style={row}><Checkbox label="Raids" {...raid.check('enabled')} /><span style={text}>Many accounts joining at once</span></div>
        {a.raid.enabled && (
          <div style={columns(180)}>
            <Input label="Joins" type="number" min={3} max={500} {...raid.number('joins')} />
            <Input label="In seconds" type="number" min={1} max={600} {...raid.number('seconds')} />
            <Select label="Then" {...raid.choose('action')} options={[{ value: 'alert', label: 'Only tell staff' }, { value: 'timeout', label: 'Time out new accounts' }, { value: 'kick', label: 'Kick new accounts' }, { value: 'ban', label: 'Ban new accounts' }]} />
            <Input label="For minutes" type="number" min={1} max={1440} {...raid.number('minutes')} />
            <Pick label="Tell staff in" {...raid.pick('alertChannelId')} options={channels} none="Nowhere" />
          </div>
        )}
      </Panel>
      <Panel style={stack}>
        <div style={row}><Checkbox label="After Discord's AutoMod" {...disc.check('enabled')} /><span style={text}>When Discord&apos;s own AutoMod blocks a message</span></div>
        {a.discord.enabled && (
          <div style={columns(180)}>
            <Select label="Also" {...disc.choose('action')} options={[{ value: 'note', label: 'Make a note' }, { value: 'warn', label: 'Warn' }, { value: 'mute', label: 'Mute' }]} />
            {a.discord.action === 'mute' && <Input label="Minutes" type="number" min={1} max={40320} {...disc.number('duration')} />}
          </div>
        )}
      </Panel>
      <Panel style={stack}>
        <div style={row}><Checkbox label="Again and again" {...esc.check('enabled')} /><span style={text}>When automod catches someone many times</span></div>
        {a.escalate.enabled && (
          <div style={columns(180)}>
            <Input label="Times" type="number" min={2} max={100} {...esc.number('count')} />
            <Input label="In minutes" type="number" min={1} max={1440} {...esc.number('minutes')} />
            <Select label="Then" {...esc.choose('action')} options={PUNISH_OPTIONS} />
            {(a.escalate.action === 'mute' || a.escalate.action === 'tempban') && <Input label="For minutes" type="number" min={1} {...esc.number('duration')} />}
          </div>
        )}
      </Panel>
      {!staff.locked && admin && <SaveRow label="Save automod" form={form} />}
    </div>
  )
}

// ── commands ────────────────────────────────────────────────────────────────

export function CommandsTab({ serverId, moderation, staff, allRoles, allChannels, admin }: FeatureProps) {
  const rules = useForm<{ rules: CommandRuleView[] }>({ rules: moderation.rules }, (v) => updateCommandRules(serverId, v.rules))
  const aliases = useModForm(serverId, moderation.settings)
  const disabled = rules.pending || aliases.pending || staff.locked || !admin
  const [command, setCommand] = useState(moderation.commands[0] ?? '')
  const p = moderation.prefix
  const al = aliases.value.aliases
  return (
    <div style={stack}>
      <Locked locked={staff.locked} admin={admin} />
      <Intro>
        Who may use which command, and where. A rule is for a command like <code>warn</code>, a command and its subcommand like <code>staff stats</code>, or <code>*</code> for
        all of them. The most exact rule counts. People who manage the server may always use every command.
      </Intro>
      <Panel style={stack}>
        <Rows title="Rules" value={rules.value.rules} onChange={(next) => rules.set({ rules: next })} blank={() => ({ command: '', allowRoles: [], denyRoles: [], allowChannels: [], denyChannels: [], versions: 'both' as const })} add="Add a rule" max={50} disabled={disabled}>
          {(r, f) => (
            <>
              <div style={columns(200)}>
                <Input label="Command" placeholder="warn, mod ban, staff, *" maxLength={64} {...f.text('command')} />
                <Select label="Versions" {...f.choose('versions')} options={[{ value: 'both', label: 'Slash and text' }, { value: 'slash', label: 'Only slash' }, { value: 'text', label: 'Only text' }, { value: 'off', label: 'Turned off' }]} />
              </div>
              {r.versions !== 'off' && (
                <div style={columns(200)}>
                  <PickMany label="Only for these roles" value={r.allowRoles} options={allRoles} disabled={disabled} onChange={(allowRoles) => f.set({ allowRoles })} />
                  <PickMany label="Not for these roles" value={r.denyRoles} options={allRoles} disabled={disabled} onChange={(denyRoles) => f.set({ denyRoles })} />
                  <PickMany label="Only in these channels" value={r.allowChannels} options={allChannels} disabled={disabled} onChange={(allowChannels) => f.set({ allowChannels })} />
                  <PickMany label="Not in these channels" value={r.denyChannels} options={allChannels} disabled={disabled} onChange={(denyChannels) => f.set({ denyChannels })} />
                </div>
              )}
            </>
          )}
        </Rows>
        {!staff.locked && admin && <SaveRow label="Save rules" form={rules} />}
      </Panel>
      <Panel style={stack}>
        <h3 style={title}>More names for text commands</h3>
        <p style={text}>The prefix is <code>{p}</code>; change it in Settings. Give a command short names of your own, like <code>{p}w</code> for <code>{p}warn</code>.</p>
        <div style={row}>
          <Select label="Command" value={command} options={moderation.commands.map((c) => ({ value: c, label: `${p}${c}` }))} onChange={(e) => setCommand(e.target.value)} />
        </div>
        {command && <Words label={`Names for ${p}${command}`} value={al[command] ?? []} disabled={disabled} onChange={(names) => aliases.set({ aliases: { ...al, [command]: names } })} />}
        <div style={{ ...row, gap: 6 }}>
          {Object.entries(al).filter(([, n]) => n.length).map(([c, n]) => <Badge key={c} variant="outline">{p}{c}: {n.join(', ')}</Badge>)}
        </div>
        {!staff.locked && admin && <SaveRow label="Save names" form={aliases} />}
      </Panel>
    </div>
  )
}

