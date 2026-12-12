import type { Metadata } from 'next'
import { connection } from 'next/server'
import { Button, EmptyState } from '@tutla/design'
import { Shell } from './shell'

export const metadata: Metadata = { title: 'Not found · Tutla Assistant' }

/** Also shown for servers that don't exist or that the viewer may not manage. */
export default async function NotFound() {
  // The navbar needs DISCORD_CLIENT_ID, which isn't there yet during the build.
  await connection()
  return (
    <Shell>
      <EmptyState action={<Button size="sm" href="/dashboard" magnetic={false}>Open dashboard</Button>}>
        There&apos;s nothing here. The page doesn&apos;t exist, or you don&apos;t have access to it.
      </EmptyState>
    </Shell>
  )
}
