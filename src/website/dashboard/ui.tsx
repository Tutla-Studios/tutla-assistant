'use client'

import { useState, useTransition, type CSSProperties, type ReactNode } from 'react'
import { Button, Select } from '@tutla/design'
import type { ActionResult } from './change'

export interface Option {
  value: string
  label: string
}

export const text: CSSProperties = { color: 'var(--text-body)', fontSize: '0.8rem', lineHeight: 1.7, margin: 0 }
export const title: CSSProperties = { margin: 0, fontSize: '0.95rem', fontWeight: 800, color: 'var(--text-strong)' }
export const row: CSSProperties = { display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 12 }
/** Checkboxes next to each other. */
export const checks: CSSProperties = { ...row, gap: 24 }
export const stack: CSSProperties = { display: 'flex', flexDirection: 'column', gap: 14 }
export const columns = (min = 220): CSSProperties => ({ display: 'grid', gap: 14, alignItems: 'start', gridTemplateColumns: `repeat(auto-fit, minmax(min(100%, ${min}px), 1fr))` })
export const fieldLabel: CSSProperties = { fontSize: '0.66rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.18em', color: 'var(--text-muted)' }

/** Runs a server action, and keeps its error and whether it is still going. */
export function useAction() {
  const [pending, start] = useTransition()
  const [result, setResult] = useState<ActionResult | null>(null)
  const run = (action: () => Promise<ActionResult>, onSuccess?: () => void) =>
    start(async () => {
      setResult(null)
      const outcome = await action().catch((): ActionResult => ({ ok: false, error: 'Could not reach the server. Please try again.' }))
      setResult(outcome)
      if (outcome.ok) onSuccess?.()
    })
  return { pending, result, run, clear: () => setResult(null) }
}

/** What came of the last action. Always in the page, so screen readers announce it. */
export function Status({ result, done = 'Saved' }: { result: ActionResult | null; done?: ReactNode }) {
  return (
    <span role="status" style={{ ...text, color: result?.ok ? 'var(--state-success-text)' : 'var(--state-error-text)', overflowWrap: 'anywhere' }}>
      {result && (result.ok ? (result.note ?? done) : result.error)}
    </span>
  )
}

/** A select that can also hold something that was deleted since it was chosen. */
export function Pick({ label, value, options, onChange, disabled, none = 'Not set', missing = 'Deleted' }: {
  label: string
  value: string
  options: Option[]
  onChange: (value: string) => void
  disabled?: boolean
  none?: string
  missing?: string
}) {
  const gone = value !== '' && !options.some((o) => o.value === value)
  return (
    <Select
      label={label}
      value={value}
      disabled={disabled}
      options={[{ value: '', label: none }, ...(gone ? [{ value, label: missing }] : []), ...options]}
      onChange={(e) => onChange(e.target.value)}
    />
  )
}

/** Choose any number of channels or roles. */
export function PickMany({ label, value: values, options, onChange, disabled, hint }: {
  label: string
  value: string[]
  options: Option[]
  onChange: (value: string[]) => void
  disabled?: boolean
  hint?: string
}) {
  const left = options.filter((o) => !values.includes(o.value))
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <Select
        label={label}
        hint={hint}
        value=""
        disabled={disabled || left.length === 0}
        options={[{ value: '', label: left.length ? 'Add…' : 'Nothing left to add' }, ...left]}
        onChange={(e) => e.target.value && onChange([...values, e.target.value])}
      />
      {values.length > 0 && (
        <div style={{ ...row, gap: 6 }}>
          {values.map((v) => {
            const name = options.find((o) => o.value === v)?.label ?? 'Deleted'
            return (
              <Button key={v} size="sm" variant="ghost" disabled={disabled} aria-label={`Remove ${name}`} onClick={() => onChange(values.filter((x) => x !== v))}>
                {name} ×
              </Button>
            )
          })}
        </div>
      )}
    </div>
  )
}
