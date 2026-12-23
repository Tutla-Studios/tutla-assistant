'use client'

import { Button, EmptyState, Panel } from '@tutla/design'
import { type ComponentType, type ReactNode, useState } from 'react'
import type { ActionResult } from './change'
import { Entry, SureButton } from './fields'
import type { FeatureProps, FormProps } from './tab'
import { row, stack, Status, useAction } from './ui'

/** A list of what a server has made with one feature, to add to, edit and delete. */
export function Items<T extends { id: number }>({ of, items, name, describe, Form, add, empty, remove }: {
  /** The props of the tab, for the form. */
  of: FeatureProps
  items: T[]
  name: (item: T) => ReactNode
  describe: (item: T) => ReactNode
  Form: ComponentType<FormProps<T>>
  add: string
  empty: string
  remove: (serverId: string, id: number) => Promise<ActionResult>
}) {
  const [open, setOpen] = useState<number | 'new' | null>(null)
  const { pending, result, run } = useAction()
  const close = () => setOpen(null)
  return (
    <>
      {open === 'new' ? <Panel><Form {...of} item={null} close={close} /></Panel> : <div><Button size="sm" onClick={() => setOpen('new')}>{add}</Button></div>}
      {items.length === 0 && open !== 'new' && <EmptyState>{empty}</EmptyState>}
      {items.map((item) => (
        <Panel key={item.id} style={stack}>
          <div style={row}>
            <Entry name={name(item)}>{describe(item)}</Entry>
            <Button size="sm" variant="ghost" aria-expanded={open === item.id} onClick={() => setOpen(open === item.id ? null : item.id)}>{open === item.id ? 'Close' : 'Edit'}</Button>
            <SureButton sure="Really delete?" disabled={pending} onClick={() => run(() => remove(of.serverId, item.id))}>Delete</SureButton>
          </div>
          {open === item.id && <Form {...of} item={item} close={close} />}
        </Panel>
      ))}
      {result && !result.ok && <Status result={result} />}
    </>
  )
}
