'use client'

/** The state of a form in the dashboard, and the props that connect a field to it: `<Input label="Name" {...form.text('name')} />` */
import { useState } from 'react'
import type { ActionResult } from './change'
import { useAction } from './ui'

/** The keys of T that hold a V. */
type KeyOf<T, V> = { [K in keyof T]-?: T[K] extends V ? K : never }[keyof T]
type Typed = { target: { value: string } }
type Ticked = { target: { checked: boolean } }

export interface Fields<T> {
  set: (change: Partial<T>) => void
  /** For Input and Textarea. */
  text: <K extends KeyOf<T, string>>(key: K) => { value: T[K]; disabled: boolean; onChange: (e: Typed) => void }
  /** For Input with type="number". */
  number: <K extends KeyOf<T, number>>(key: K) => { value: T[K]; disabled: boolean; onChange: (e: Typed) => void }
  /** For Checkbox. */
  check: <K extends KeyOf<T, boolean>>(key: K) => { checked: T[K]; disabled: boolean; onChange: (e: Ticked) => void }
  /** For Select, where the options are all the values there are. */
  choose: <K extends KeyOf<T, string>>(key: K) => { value: T[K]; disabled: boolean; onChange: (e: Typed) => void }
  /** For Pick, when it may also be nothing. */
  pick: (key: KeyOf<T, string | null>) => { value: string; disabled: boolean; onChange: (value: string) => void }
  /** For fields of our own, which give the new value itself. */
  bind: <K extends keyof T>(key: K) => { value: T[K]; disabled: boolean; onChange: (value: T[K]) => void }
}

export function fieldsOf<T>(value: T, set: (change: Partial<T>) => void, disabled: boolean): Fields<T> {
  const to = (key: keyof T, next: unknown) => set({ [key]: next } as Partial<T>)
  const typed = <K extends keyof T>(key: K) => ({ value: value[key], disabled, onChange: (e: Typed) => to(key, e.target.value) })
  return {
    set,
    text: typed,
    choose: typed,
    number: (key) => ({ value: value[key], disabled, onChange: (e) => to(key, Number(e.target.value)) }),
    check: (key) => ({ checked: value[key], disabled, onChange: (e) => to(key, e.target.checked) }),
    pick: (key) => ({ value: (value[key] as string | null) ?? '', disabled, onChange: (next) => to(key, next || null) }),
    bind: (key) => ({ value: value[key], disabled, onChange: (next) => to(key, next) }),
  }
}

export interface Form<T> extends Fields<T> {
  value: T
  pending: boolean
  result: ActionResult | null
  save: () => void
  cancel?: () => void
}

/** `close` is for forms that go away once they are saved. */
export function useForm<T>(initial: T | (() => T), save: (value: T) => Promise<ActionResult>, close?: () => void): Form<T> {
  const { pending, result, run, clear } = useAction()
  const [value, setValue] = useState<T>(initial)
  const set = (change: Partial<T>) => {
    clear()
    setValue((v) => ({ ...v, ...change }))
  }
  return { ...fieldsOf(value, set, pending), value, pending, result, save: () => run(() => save(value), close), cancel: close }
}

/** The form of an item in a list. A new one, when `item` is null, goes away once it is saved. */
export const useItemForm = <T extends { id: number }>(
  { item, close, serverId }: { item: T | null; close: () => void; serverId: string },
  blank: T,
  save: (serverId: string, id: number | null, value: T) => Promise<ActionResult>,
) => useForm(item ?? blank, (value) => save(serverId, item?.id ?? null, value), item ? undefined : close)
