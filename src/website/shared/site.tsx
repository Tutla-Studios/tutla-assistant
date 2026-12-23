'use client'

import { Button, Navbar } from '@tutla/design'
import { FEATURES } from '@/website/features/list'
import { IconGithub } from './icons'
import { GITHUB, inviteLinks, TOS } from './links'

export function SiteNavbar({ clientId }: { clientId: string }) {
  const { primaryHref } = inviteLinks(clientId)
  return (
    <Navbar
      className="site-nav"
      brand="tutla"
      brandSuffix=".assistant"
      brandHref="/"
      links={[
        { label: 'Features', href: '/features' },
        { label: 'Commands', href: '/commands' },
        { label: 'Premium', href: '/premium' },
        { label: 'Add', href: '/#add' },
        { label: 'FAQ', href: '/#faq' },
        { label: 'Dashboard', href: '/dashboard' },
      ]}
      social={[{ href: GITHUB, icon: <IconGithub /> }]}
      action={
        <Button variant="accent" size="sm" href={primaryHref} magnetic={false} style={{ whiteSpace: 'nowrap' }}>
          Add to Discord
        </Button>
      }
    />
  )
}

const PAGES = [
  ...FEATURES.map((f) => ({ label: f.name, href: `/features/${f.slug}` })),
  { label: 'Commands', href: '/commands' },
  { label: 'Premium', href: '/premium' },
  { label: 'Guides', href: '/guides' },
]

export function SiteFooter() {
  return (
    <footer
      style={{
        position: 'relative',
        zIndex: 1,
        borderTop: '1px solid var(--border-1)',
        padding: '28px var(--container-pad)',
        textAlign: 'center',
        color: 'var(--text-muted)',
        fontFamily: 'var(--font-mono)',
        fontSize: '0.74rem',
      }}
    >
      <nav aria-label="Pages" style={{ display: 'flex', gap: '10px 20px', justifyContent: 'center', flexWrap: 'wrap', marginBottom: 18 }}>
        {PAGES.map((p) => <a key={p.href} href={p.href} style={{ color: 'var(--text-body)' }}>{p.label}</a>)}
      </nav>
      <div style={{ display: 'flex', gap: 18, justifyContent: 'center', flexWrap: 'wrap' }}>
        <span>Tutla Assistant · by <a href="https://tutla.net" style={{ color: 'inherit' }}>Tutla</a> · free &amp; open source</span>
        <a href={GITHUB} style={{ color: 'var(--text-gold-soft)' }}>GitHub</a>
        <a href={TOS} style={{ color: 'var(--text-gold-soft)' }}>Terms</a>
      </div>
    </footer>
  )
}
