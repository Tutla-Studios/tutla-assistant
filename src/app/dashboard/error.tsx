'use client'

import { Button, EmptyState } from '@tutla/design'
import { SiteNavbar } from '@/website/shared/site'
import { wrap } from '@/website/shared/wrap'

export default function DashboardError({ reset }: { error: Error; reset: () => void }) {
  return (
    <>
      <SiteNavbar clientId="" />
      <main style={{ flex: 1, position: 'relative', zIndex: 1, padding: '120px 0 72px' }}>
        <div style={wrap}>
          <EmptyState action={<Button size="sm" variant="ghost" onClick={reset}>Try again</Button>}>
            The dashboard couldn&apos;t load. The Tutla account service may be unavailable.
          </EmptyState>
        </div>
      </main>
    </>
  )
}
