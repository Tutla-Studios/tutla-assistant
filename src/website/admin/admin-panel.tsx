'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Badge, Breadcrumbs, Button, Checkbox, EmptyState, Input, Note, PageHeader, Panel, StatCard, Textarea } from '@tutla/design'
import type { AdminServer, AdminUser, BotStats } from '@/lib/account/admin'
import { AdminLevel, EDITABLE, type EditableField } from '@/lib/account/admin-levels'
import { ServerIcon } from '@/website/dashboard/server-icon'
import { columns, row, stack, Status, text, title, useAction } from '@/website/dashboard/ui'
import { IconInfo, IconLog, IconRefresh, IconSearch, IconServer, IconSpark, IconUsers } from '@/website/shared/icons'
import { SideNav } from '@/website/shared/side-nav'
import { changeUser, publish, restartBot } from './actions'
import { ADMIN_TABS, type AdminTab } from './sections'

export interface AdminData {
  stats?: BotStats
  users?: { users: AdminUser[]; total: number; pages: number }
  servers?: AdminServer[]
  changelog?: { id: number; version: string; body: string }[]
  logs?: string
}

const ITEMS = [
  { id: 'overview', label: 'Overview', Icon: IconInfo },
  { id: 'users', label: 'Users', Icon: IconUsers },
  { id: 'servers', label: 'Servers', Icon: IconServer },
  { id: 'changelog', label: 'Release notes', Icon: IconSpark },
  { id: 'logs', label: 'Logs', Icon: IconLog },
] satisfies { id: AdminTab; label: string; Icon: unknown }[]

const num = (n: number) => n.toLocaleString('en')

function uptime(seconds: number): string {
  const d = Math.floor(seconds / 86_400)
  const h = Math.floor((seconds % 86_400) / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  return d ? `${d}d ${h}h` : h ? `${h}h ${m}m` : `${m}m`
}

function Overview({ stats, level }: { stats?: BotStats; level: number }) {
  const [sure, setSure] = useState(false)
  const { pending, result, run } = useAction()
  return (
    <div style={stack}>
      {stats && (
        <div style={{ display: 'grid', gap: 14, gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 150px), 1fr))' }}>
          <StatCard label="servers" value={num(stats.servers)} />
          <StatCard label="members" value={num(stats.members)} />
          <StatCard label="users" value={num(stats.users)} />
          <StatCard label="Tutla accounts" value={num(stats.accounts)} />
          <StatCard label="uptime" value={uptime(stats.uptime)} />
          <StatCard label="ping" value={`${stats.ping}ms`} />
          <StatCard label="memory" value={`${num(stats.memoryMb)}MB`} />
        </div>
      )}
      {stats && <p style={text}>Running on Node.js {stats.node}</p>}
      {level >= AdminLevel.Root && (
        <Panel style={stack}>
          <h3 style={title}>Restart</h3>
          <p style={text}>Stops the bot and this website. Docker starts them again, which takes about a minute.</p>
          <div style={row}>
            <Button size="sm" variant="danger" disabled={pending} onBlur={() => setSure(false)} onClick={() => (sure ? run(() => restartBot()) : setSure(true))}>{sure ? 'Really restart?' : 'Restart'}</Button>
            <Status result={result} done="Restarting…" />
          </div>
        </Panel>
      )}
    </div>
  )
}

function UserCard({ user, level }: { user: AdminUser; level: number }) {
  const { pending, result, run } = useAction()
  const [coins, setCoins] = useState(String(user.coins))
  const [xp, setXp] = useState(String(user.xp))
  const can = (field: EditableField) => level >= EDITABLE[field]
  const amount = (label: string, field: 'coins' | 'xp', value: string, set: (v: string) => void) => (
    <div style={{ ...row, alignItems: 'flex-end', gap: 8, flexWrap: 'nowrap' }}>
      <Input label={label} type="number" value={value} disabled={pending} onChange={(e) => set(e.target.value)} style={{ flex: 1, minWidth: 0 }} />
      <Button size="sm" variant="ghost" aria-label={`Save ${label}`} disabled={pending || value === String(user[field])} onClick={() => run(() => changeUser(user.id, field, value))}>Save</Button>
    </div>
  )
  return (
    <Panel style={stack}>
      <div style={row}>
        <div style={{ flex: 1, minWidth: 180 }}>
          <div style={{ ...title, fontSize: '0.86rem', overflowWrap: 'anywhere' }}>{user.name ?? 'Unknown user'}</div>
          <div style={{ ...text, fontSize: '0.74rem', overflowWrap: 'anywhere' }}>
            {user.id}{user.account ? ` · Tutla @${user.account.username}, level ${user.account.permissionLevel}` : ' · no Tutla account'}
          </div>
        </div>
        {(user.premium || (user.account?.premiumTier ?? 0) > 0) && <Badge variant="outline">Premium</Badge>}
        {user.banned && <Badge variant="outline" tone="error">Banned</Badge>}
      </div>
      <div style={{ ...row, gap: 24 }}>
        <Checkbox label="Premium in the bot" hint={(user.account?.premiumTier ?? 0) > 0 ? 'Already has it through Tutla Premium.' : undefined} checked={user.premium} disabled={pending || !can('premium')} onChange={(e) => run(() => changeUser(user.id, 'premium', e.target.checked))} />
        <Checkbox label="Banned from the bot" checked={user.banned} disabled={pending || !can('banned')} onChange={(e) => run(() => changeUser(user.id, 'banned', e.target.checked))} />
      </div>
      {can('coins') && <div style={columns()}>{amount('Coins', 'coins', coins, setCoins)}{amount('XP', 'xp', xp, setXp)}</div>}
      {!can('coins') && <p style={text}>{num(user.coins)} coins, {num(user.xp)} XP</p>}
      <Status result={result} />
    </Panel>
  )
}

function Users({ data, query, page, level, go }: { data: NonNullable<AdminData['users']>; query: string; page: number; level: number; go: (params: Record<string, string>) => void }) {
  const [typed, setTyped] = useState(query)
  return (
    <div style={stack}>
      <form
        style={{ ...row, alignItems: 'flex-end' }}
        onSubmit={(e) => {
          e.preventDefault()
          go({ tab: 'users', q: typed.trim() })
        }}
      >
        <Input type="search" aria-label="Search users" placeholder="Discord ID, or a Tutla or Discord username" prefix={<IconSearch width={15} height={15} />} value={typed} onChange={(e) => setTyped(e.target.value)} style={{ flex: '1 1 240px', minWidth: 0 }} />
        <Button type="submit" size="sm">Search</Button>
      </form>
      <p style={text}>{num(data.total)} {data.total === 1 ? 'user' : 'users'}. Permission levels are set on the Tutla account site.</p>
      {data.users.length ? data.users.map((u) => <UserCard key={`${u.id} ${u.coins} ${u.xp}`} user={u} level={level} />) : <EmptyState>Nobody fits that.</EmptyState>}
      {data.pages > 1 && (
        <div style={row}>
          <Button size="sm" variant="ghost" disabled={page <= 1} onClick={() => go({ tab: 'users', q: query, page: String(page - 1) })}>Previous</Button>
          <span style={text}>Page {Math.min(page, data.pages)} of {data.pages}</span>
          <Button size="sm" variant="ghost" disabled={page >= data.pages} onClick={() => go({ tab: 'users', q: query, page: String(page + 1) })}>Next</Button>
        </div>
      )}
    </div>
  )
}

function Servers({ servers }: { servers: AdminServer[] }) {
  const [query, setQuery] = useState('')
  const q = query.trim().toLowerCase()
  const shown = servers.filter((s) => s.name.toLowerCase().includes(q) || s.id === q)
  return (
    <div style={stack}>
      <Input type="search" aria-label="Search servers" placeholder="Name or ID" prefix={<IconSearch width={15} height={15} />} value={query} onChange={(e) => setQuery(e.target.value)} />
      {shown.length === 0 && <EmptyState>No servers fit that.</EmptyState>}
      {shown.slice(0, 200).map((s) => (
        <Panel key={s.id} style={{ ...row, padding: '14px 18px' }}>
          <ServerIcon name={s.name} src={s.icon} size={36} />
          <div style={{ flex: 1, minWidth: 180 }}>
            <div style={{ ...title, fontSize: '0.86rem', overflowWrap: 'anywhere' }}>{s.name}</div>
            <div style={{ ...text, fontSize: '0.74rem', overflowWrap: 'anywhere' }}>{num(s.members)} members · {s.id} · owner {s.ownerId} · since {new Date(s.joined).toLocaleDateString('en-GB', { timeZone: 'UTC' })}</div>
          </div>
          {!s.isAdmin && <Badge variant="outline" tone="warning">Missing permission</Badge>}
        </Panel>
      ))}
    </div>
  )
}

function Changelog({ entries }: { entries: NonNullable<AdminData['changelog']> }) {
  const [version, setVersion] = useState('')
  const [body, setBody] = useState('')
  const { pending, result, run } = useAction()
  return (
    <div style={stack}>
      <Panel style={stack}>
        <p style={text}>The newest one is shown by <code>/changelog</code>. Discord&apos;s markdown works.</p>
        <Input label="Version" placeholder="3.1" maxLength={20} value={version} disabled={pending} onChange={(e) => setVersion(e.target.value)} />
        <Textarea label="Release notes" rows={6} maxLength={4000} value={body} disabled={pending} onChange={(e) => setBody(e.target.value)} />
        <div style={row}>
          <Button size="sm" disabled={pending || !version.trim() || !body.trim()} onClick={() => run(() => publish(version, body), () => {
            setVersion('')
            setBody('')
          })}>{pending ? 'Publishing…' : 'Publish'}</Button>
          <Status result={result} done="Published" />
        </div>
      </Panel>
      {entries.map((e) => (
        <Panel key={e.id}>
          <h3 style={title}>{e.version}</h3>
          <p style={{ ...text, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{e.body}</p>
        </Panel>
      ))}
    </div>
  )
}

export default function AdminPanel({ tab, level, query, page, botOnline, data }: { tab: AdminTab; level: number; query: string; page: number; botOnline: boolean; data: AdminData }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const go = (params: Record<string, string>) => start(() => router.push(`/admin?${new URLSearchParams(Object.entries(params).filter(([, v]) => v))}`))
  return (
    <>
      <Breadcrumbs items={[{ label: 'Dashboard', href: '/dashboard' }, { label: 'Admin' }]} style={{ marginBottom: 20 }} />
      <PageHeader
        title="Admin panel"
        description={`Your permission level is ${level}`}
        actions={<Button size="sm" variant="ghost" disabled={pending} onClick={() => start(() => router.refresh())}><IconRefresh width={14} height={14} /> {pending ? 'Loading…' : 'Refresh'}</Button>}
      />
      {!botOnline && <Note tone="warning" style={{ marginBottom: 16 }}>Tutla Assistant isn&apos;t connected to Discord right now, so some things are missing.</Note>}
      <div className="tutla-sidebar-layout server-layout">
        <SideNav sections={[{ title: 'Admin', items: ITEMS.filter((i) => level >= ADMIN_TABS[i.id]) }]} active={tab} onOpen={(id) => go({ tab: id })} />
        <div style={{ opacity: pending ? 0.6 : 1 }}>
          {tab === 'overview' && <Overview stats={data.stats} level={level} />}
          {tab === 'users' && data.users && <Users data={data.users} query={query} page={page} level={level} go={go} />}
          {tab === 'servers' && data.servers && <Servers servers={data.servers} />}
          {tab === 'changelog' && data.changelog && <Changelog entries={data.changelog} />}
          {tab === 'logs' && (
            <Panel>
              <pre tabIndex={0} aria-label="Recent logs" style={{ ...text, fontSize: '0.72rem', margin: 0, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', maxHeight: '70vh', overflowY: 'auto' }}>{data.logs || 'No logs yet.'}</pre>
            </Panel>
          )}
        </div>
      </div>
    </>
  )
}
