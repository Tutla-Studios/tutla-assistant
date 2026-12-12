import type { Metadata } from 'next'
import './globals.css'
import '@tutla/design/styles'
import { BackgroundGrid } from '@tutla/design/animations'

export const metadata: Metadata = {
  title: 'Tutla Assistant',
  description: 'A Discord bot for your server and for you: tickets, forms, moderation, levels, giveaways, image editing, AI, games and more.',
}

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
