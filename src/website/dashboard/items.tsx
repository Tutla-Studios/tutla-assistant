'use client'

import { Button, EmptyState, Panel } from '@tutla/design'
import { type ReactNode, useState } from 'react'
import { removeStarboard } from '@/systems/starboards/actions'
import { row, stack, Status, text, title, useAction } from './ui'

export function Items<T extends { id: number }>({ items, name, describe, form, add, empty, remove }: {
  items: T[]
  name: (item: T) => ReactNode
  describe: (item: T) => ReactNode
  form: (item: T | null, close: () => void) => ReactNode
  add: string
  empty: string
  remove: (id: number) => ReturnType<typeof removeStarboard>
}) {
  const [open, setOpen] = useState<number | 'new' | null>(null)
  const [sure, setSure] = useState<number | null>(null)
  const { pending, result, run } = useAction()
  const close = () => setOpen(null)
  return (
    <>
      {open === 'new' ? <Panel>{form(null, close)}</Panel> : <div><Button size="sm" onClick={() => setOpen('new')}>{add}</Button></div>}
      {items.length === 0 && open !== 'new' && <EmptyState>{empty}</EmptyState>}
      {items.map((item) => (
        <Panel key={item.id} style={stack}>
          <div style={row}>
            <div style={{ flex: 1, minWidth: 180 }}>
              <div style={{ ...title, fontSize: '0.86rem', overflowWrap: 'anywhere' }}>{name(item)}</div>
              <div style={{ ...text, fontSize: '0.74rem', overflowWrap: 'anywhere' }}>{describe(item)}</div>
            </div>
            <Button size="sm" variant="ghost" aria-expanded={open === item.id} onClick={() => setOpen(open === item.id ? null : item.id)}>{open === item.id ? 'Close' : 'Edit'}</Button>
            <Button
              size="sm"
              variant="danger"
              disabled={pending}
              onBlur={() => setSure(null)}
              onClick={() => (sure === item.id ? run(() => remove(item.id)) : setSure(item.id))}
            >
              {sure === item.id ? 'Really delete?' : 'Delete'}
            </Button>
          </div>
          {open === item.id && form(item, close)}
        </Panel>
      ))}
      {result && !result.ok && <Status result={result} />}
    </>
  )
}
