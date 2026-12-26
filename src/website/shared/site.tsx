'use client'

import { Button, Navbar, TutlaFooter, type FooterColumn } from '@tutla/design'
import { FEATURES } from '@/website/features/list'
import { IconGithub } from './icons'
import { DISCORD, GITHUB, inviteLinks, TOS } from './links'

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

/** The assistant's own footer columns. They come first; the shared Tutla columns follow below. */
const COLUMNS: FooterColumn[] = [
  {
    title: 'Features',
    links: FEATURES.map((f) => ({ label: f.name, href: `/features/${f.slug}` })),
  },
  {
    title: 'Assistant',
    links: [
      { label: 'Commands', href: '/commands' },
      { label: 'Premium', href: '/premium' },
      { label: 'Guides', href: '/guides' },
      { label: 'Dashboard', href: '/dashboard' },
      { label: 'Support server', href: DISCORD, external: true },
      { label: 'Source on GitHub', href: GITHUB, external: true },
      { label: 'Terms', href: TOS, external: true },
    ],
  },
]

export function SiteFooter() {
  return (
    <TutlaFooter
      brandSuffix=".assistant"
      brandHref="/"
      blurb="A free, open-source Discord bot for staff, tickets, levels, music and more."
      site="assistant.tutla.net"
      siteColumns={COLUMNS}
      copyright={`© ${new Date().getFullYear()} Tutla. Tutla Assistant is free and open source.`}
    />
  )
}
