'use client'

import type { CSSProperties } from 'react'
import { Button, Navbar } from '@tutla/design'
import { IconGithub } from './icons'

export const GITHUB = 'https://github.com/TutlaMC/tutla-assistant'
export const DISCORD = 'https://discord.tutla.net'
export const TOS = 'https://tutla.net/legal'

export const wrap: CSSProperties = {
  maxWidth: 'var(--container-max)',
  margin: '0 auto',
  paddingLeft: 'var(--container-pad)',
  paddingRight: 'var(--container-pad)',
}

export function inviteLinks(clientId: string) {
  const inviteAnywhere = `https://discord.com/oauth2/authorize?client_id=${clientId}&integration_type=1&scope=applications.commands`
  const inviteServer = `https://discord.com/oauth2/authorize?client_id=${clientId}&permissions=8&integration_type=0&scope=applications.commands+bot`
  const primaryHref = clientId ? inviteAnywhere : DISCORD
  return { primaryHref, inviteServer }
}

export function SiteNavbar({ clientId }: { clientId: string }) {
  const { primaryHref } = inviteLinks(clientId)
  return (
    <Navbar
      brand="tutla"
      brandSuffix=".assistant"
      brandHref="/"
      links={[
        { label: 'Features', href: '/#features' },
        { label: 'Commands', href: '/commands' },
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
        display: 'flex',
        gap: 18,
        justifyContent: 'center',
        flexWrap: 'wrap',
      }}
    >
      <span>Tutla Assistant · by TutlaMC · free &amp; open source</span>
      <a href={GITHUB} style={{ color: 'var(--text-gold-soft)' }}>GitHub</a>
      <a href={TOS} style={{ color: 'var(--text-gold-soft)' }}>Terms</a>
    </footer>
  )
}
