/** Parts of the public pages about features, commands and guides. */
import type { CSSProperties, ReactNode } from 'react'
import { Button, Panel } from '@tutla/design'
import type { Guide } from '@/lib/site/guides'
import { text } from './shell'
import { DISCORD, inviteLinks } from './links'

export const grid = (min: number): CSSProperties => ({ display: 'grid', gap: 14, gridTemplateColumns: `repeat(auto-fill, minmax(min(100%, ${min}px), 1fr))` })

export function PageTitle({ children, intro }: { children: ReactNode; intro: ReactNode }) {
  return (
    <header style={{ marginBottom: 28 }}>
      <h1 style={{ margin: 0, color: '#fff', fontSize: 'var(--fs-h2)', fontWeight: 800, lineHeight: 'var(--lh-tight)', letterSpacing: 'var(--ls-heading)', overflowWrap: 'anywhere' }}>{children}</h1>
      <p style={{ ...text, fontSize: 'var(--fs-lead)', maxWidth: '62ch', marginTop: 14 }}>{intro}</p>
    </header>
  )
}

export function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section style={{ marginTop: 48 }}>
      <h2 style={{ margin: '0 0 16px', color: '#fff', fontSize: '1.3rem', fontWeight: 800 }}>{title}</h2>
      {children}
    </section>
  )
}

/** A panel with a heading and a text. With `href`, the whole panel is a link. */
export function Card({ title, children, href }: { title: ReactNode; children: ReactNode; href?: string }) {
  return (
    <Panel href={href} style={{ display: 'block', height: '100%', textDecoration: 'none' }}>
      <h3 style={{ margin: '0 0 6px', color: 'var(--text-strong)', fontSize: '0.95rem', fontWeight: 700, overflowWrap: 'anywhere' }}>{title}</h3>
      <p style={text}>{children}</p>
    </Panel>
  )
}

export function AddButtons() {
  const clientId = process.env.DISCORD_CLIENT_ID ?? ''
  const { primaryHref, inviteServer } = inviteLinks(clientId)
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
      <Button href={clientId ? inviteServer : DISCORD}>Add to your server</Button>
      {clientId && <Button variant="ghost" href={primaryHref} magnetic={false}>Use it anywhere</Button>}
    </div>
  )
}

export function GuideCards({ guides }: { guides: Guide[] }) {
  return <div style={grid(290)}>{guides.map((g) => <Card key={g.url} title={g.title} href={g.url}>{g.summary}</Card>)}</div>
}
