import type { CSSProperties } from 'react'

/**
 * The width of the page. In a file of its own because server components can't read values from a
 * 'use client' file like site.tsx.
 */
export const wrap: CSSProperties = {
  maxWidth: 'var(--container-max)',
  margin: '0 auto',
  paddingLeft: 'var(--container-pad)',
  paddingRight: 'var(--container-pad)',
}
