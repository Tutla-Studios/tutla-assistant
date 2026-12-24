import type { Metadata, Viewport } from 'next'
import './globals.css'
import '@tutla/design/styles'
import { BackgroundGrid } from '@tutla/design/animations'
import { SITE_NAME } from '@/lib/site/seo'
import { siteUrl } from '@/lib/site/urls'

// A function, not an object: the address and the tokens are only known at runtime, not while the Docker image builds.
export function generateMetadata(): Metadata {
  return {
    metadataBase: new URL(siteUrl()),
    title: { default: SITE_NAME, template: `%s · ${SITE_NAME}` },
    applicationName: SITE_NAME,
    // Proves to Google Search Console and Bing Webmaster Tools that the site is ours.
    verification: {
      google: process.env.GOOGLE_SITE_VERIFICATION || undefined,
      other: process.env.BING_SITE_VERIFICATION ? { 'msvalidate.01': process.env.BING_SITE_VERIFICATION } : undefined,
    },
  }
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
