'use client'

import { Badge, Breadcrumbs, EmptyState, PageHeader, Panel } from '@tutla/design'
import { ServerIcon } from '@/website/dashboard/server-icon'
import { stack, text, title } from '@/website/dashboard/ui'

/** What a staff member who doesn't manage the server sees when they open it. */
export function StaffHome({ server, roles, permissions }: {
  server: { id: string; name: string; icon: string | null }
  /** The names of their staff roles. */
  roles: string[]
  /** What they may do, as labels. */
  permissions: string[]
}) {
  return (
    <>
      <Breadcrumbs items={[{ label: 'Dashboard', href: '/dashboard' }, { label: server.name }]} style={{ marginBottom: 20 }} />
      <PageHeader
        icon={<ServerIcon name={server.name} src={server.icon} size={60} />}
        title={server.name}
        description="Your staff overview"
        actions={roles.map((r) => <Badge key={r} variant="outline">{r}</Badge>)}
      />
      <div style={stack}>
        <Panel style={stack}>
          <h3 style={title}>What you can do</h3>
          {permissions.length ? (
            <ul style={{ ...text, margin: 0, paddingLeft: 18 }}>
              {permissions.map((p) => <li key={p}>{p}</li>)}
            </ul>
          ) : (
            <EmptyState>Your staff roles don&apos;t give you any permissions yet.</EmptyState>
          )}
        </Panel>
      </div>
    </>
  )
}
