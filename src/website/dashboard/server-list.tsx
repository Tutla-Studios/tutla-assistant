'use client'

import { useMemo, useState, useTransition, type CSSProperties, type ReactNode } from 'react'
import { Avatar, Badge, Button, EmptyState, Input, Note, PageHeader, Panel, StatCard } from '@tutla/design'
import type { ServerList as List, ServerSummary } from '@/lib/discord/servers'
import { inviteLinks } from '@/website/shared/links'
import { IconRefresh, IconSearch, IconServer } from '@/website/shared/icons'
import { refreshServers, signOut } from './actions'
import { ServerIcon } from './server-icon'

interface Props {
  viewer: { name: string; username: string; avatarUrl: string | null; discord: { username: string | null } | null }
  profile: { coins: number; xp: number } | null
  premium: boolean
  /** May open the admin panel. */
  staff: boolean
  list: List
  clientId: string
  accountUrl: string
}

const grid: CSSProperties = { display: 'grid', gap: 14, gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 300px), 1fr))' }
const small: CSSProperties = { fontSize: '0.74rem', color: 'var(--text-muted)' }

function members(s: { memberCount: number | null; onlineCount: number | null }) {
  if (s.memberCount === null) return null
  const online = s.onlineCount === null ? '' : ` · ${s.onlineCount.toLocaleString('en')} online`
  return `${s.memberCount.toLocaleString('en')} ${s.memberCount === 1 ? 'member' : 'members'}${online}`
}

function ServerCard({ server, children }: { server: List['addable'][number]; children: ReactNode }) {
  return (
    <Panel style={{ display: 'flex', flexDirection: 'column', gap: 16, height: '100%' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, minWidth: 0 }}>
        <ServerIcon name={server.name} src={server.icon} />
        <div style={{ minWidth: 0 }}>
          <h3 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 800, color: 'var(--text-strong)', overflowWrap: 'anywhere' }}>{server.name}</h3>
          <div style={small}>{members(server)}</div>
        </div>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginTop: 'auto' }}>{children}</div>
    </Panel>
  )
}

function Section({ title, count, children }: { title: string; count: number; children: ReactNode }) {
  return (
    <section style={{ marginTop: 36 }}>
      <h2 style={{ margin: '0 0 14px', fontSize: '1.1rem', fontWeight: 800, color: '#fff' }}>
        {title} <span style={{ ...small, fontWeight: 400 }}>{count}</span>
      </h2>
      {children}
    </section>
  )
}

export default function ServerList({ viewer, profile, premium, staff, list, clientId, accountUrl }: Props) {
  const [query, setQuery] = useState('')
  const [pending, start] = useTransition()
  const { inviteServer } = inviteLinks(clientId)

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase()
    return (s: { name: string }) => s.name.toLowerCase().includes(q)
  }, [query])
  const servers = list.servers.filter(matches)
  const addable = list.addable.filter(matches)
  const manageable = list.servers.filter((s) => s.access).length

  const card = (s: ServerSummary) => (
    <ServerCard key={s.id} server={s}>
      {s.access ? (
        <Button size="sm" href={`/dashboard/${s.id}`} magnetic={false}>Manage</Button>
      ) : (
        <Badge variant="outline" tone="muted">View only</Badge>
      )}
      {s.access === 'team' && <Badge variant="outline">Team</Badge>}
      {s.access === 'staff' && <Badge variant="outline">Staff</Badge>}
      {!s.botIsAdmin && <Badge variant="outline" tone="warning">Missing permission</Badge>}
    </ServerCard>
  )

  return (
    <>
      <PageHeader
        icon={<Avatar name={viewer.name} src={viewer.avatarUrl} size={52} />}
        title={viewer.name}
        description={viewer.discord ? `@${viewer.username} · Discord @${viewer.discord.username ?? 'connected'}` : `@${viewer.username}`}
        actions={
          <>
            {staff && <Button size="sm" variant="ghost" href="/admin" magnetic={false}>Admin panel</Button>}
            <Button size="sm" variant="ghost" disabled={pending} onClick={() => start(() => refreshServers())}>
              <IconRefresh width={14} height={14} /> {pending ? 'Refreshing…' : 'Refresh'}
            </Button>
            <Button size="sm" variant="ghost" href={accountUrl} magnetic={false}>Tutla account</Button>
            <Button size="sm" variant="plain" onClick={() => start(() => signOut())}>Sign out</Button>
          </>
        }
      />

      {!list.botOnline && (
        <Note tone="warning" style={{ marginBottom: 16 }}>Tutla Assistant is offline right now, so your servers can&apos;t be shown. Try again in a minute.</Note>
      )}
      {!viewer.discord && (
        <Note style={{ marginBottom: 16 }}>
          Connect Discord to see the servers you are in. Until then, you only see servers whose team you are on.{' '}
          <a href="/connect" style={{ color: 'var(--text-gold)' }}>Connect Discord</a>
        </Note>
      )}
      {list.discordUnavailable && (
        <Note tone="warning" style={{ marginBottom: 16 }}>
          Discord didn&apos;t return your servers. Refresh in a minute, or <a href="/connect" style={{ color: 'inherit' }}>reconnect your Discord account</a>.
        </Note>
      )}

      <div style={{ display: 'grid', gap: 14, gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 225px), 1fr))', overflowWrap: 'anywhere' }}>
        <StatCard label="servers you can manage" value={manageable} />
        <StatCard label="coins" value={(profile?.coins ?? 0).toLocaleString('en')} />
        <StatCard label="XP" value={(profile?.xp ?? 0).toLocaleString('en')} />
        <StatCard label="plan" value={premium ? 'Tutla Premium' : 'Free'} />
      </div>

      <Input
        type="search"
        aria-label="Search servers"
        placeholder="Search servers"
        prefix={<IconSearch width={15} height={15} />}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        style={{ marginTop: 24 }}
      />

      <Section title="Your servers" count={servers.length}>
        {servers.length > 0 ? (
          <div style={grid}>{servers.map(card)}</div>
        ) : (
          <EmptyState
            icon={<IconServer />}
            action={!query && clientId ? <Button size="sm" href={inviteServer} magnetic={false}>Add to a server</Button> : undefined}
          >
            {query ? 'No servers match your search.' : "Tutla Assistant isn't in any of your servers yet."}
          </EmptyState>
        )}
      </Section>

      {addable.length > 0 && clientId && (
        <Section title="Add Tutla Assistant" count={addable.length}>
          <div style={grid}>
            {addable.map((s) => (
              <ServerCard key={s.id} server={s}>
                <Button size="sm" variant="ghost" href={`${inviteServer}&guild_id=${s.id}&disable_guild_select=true`} external magnetic={false}>
                  Add to server
                </Button>
              </ServerCard>
            ))}
          </div>
        </Section>
      )}
    </>
  )
}
