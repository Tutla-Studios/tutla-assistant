import type { CSSProperties, ReactNode } from 'react'
import { SiteFooter, SiteNavbar } from './site'
import { wrap } from './wrap'

export const text: CSSProperties = { color: 'var(--text-body)', fontSize: '0.84rem', lineHeight: 1.7, margin: 0 }

/** Navbar, content and footer. `narrow` is for single-purpose pages like the login. */
export function Shell({ children, narrow = false }: { children: ReactNode; narrow?: boolean }) {
  return (
    <>
      <SiteNavbar clientId={process.env.DISCORD_CLIENT_ID ?? ''} />
      <main style={{ flex: 1, width: '100%', position: 'relative', zIndex: 1, padding: '120px 0 72px', fontFamily: 'var(--font-mono)' }}>
        <div style={narrow ? { ...wrap, maxWidth: 560 } : wrap}>{children}</div>
      </main>
      <SiteFooter />
    </>
  )
}
