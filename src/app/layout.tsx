import type { Metadata, Viewport } from 'next'
import './globals.css'
import '@tutla/design/styles'
import { BackgroundGrid } from '@tutla/design/animations'
import { SITE_NAME } from '@/lib/site/seo'
import { siteUrl } from '@/lib/site/urls'

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: { default: SITE_NAME, template: `%s · ${SITE_NAME}` },
  applicationName: SITE_NAME,
}

// Also the colour Discord gives a link to this site.
export const viewport: Viewport = { themeColor: '#cdb17f' }

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning style={{ background: "#0a0805" }}>
      <body
        style={{
          minHeight: '100vh',
          display: 'flex',
          flexDirection: 'column',
          background: 'radial-gradient(ellipse 80% 40% at 50% -5%, #332217 0%, #0a0805 55%)',
          backgroundAttachment: 'fixed',
        }}
      >
        <BackgroundGrid />
        {children}
      </body>
    </html>
  )
}
