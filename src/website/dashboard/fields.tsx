'use client'

import { useState, type ReactNode } from 'react'
import { Badge, Button, Input, Select, Textarea } from '@tutla/design'
import type { MessageSpec } from '@/lib/messages/message-spec'
import { type Fields, fieldsOf, type Form } from './form'
import { MessageEditor } from './message-editor'
import type { FeatureProps } from './tab'
import { columns, fieldLabel, Pick, row, stack, Status, text, title, type Option } from './ui'

/** Save and cancel, with what came of it. */
export function SaveRow<T>({ form: { pending, result, save, cancel }, label }: { form: Form<T>; label: string }) {
  return (
    <div style={row}>
      <Button size="sm" disabled={pending} onClick={save}>{pending ? 'Saving…' : label}</Button>
      {cancel && <Button size="sm" variant="ghost" disabled={pending} onClick={cancel}>Cancel</Button>}
      <Status result={result} />
    </div>
  )
}

/** For what can't be undone: it has to be pressed twice. */
export function SureButton({ children, sure, disabled, onClick }: { children: ReactNode; sure: string; disabled?: boolean; onClick: () => void }) {
  const [asked, setAsked] = useState(false)
  return <Button size="sm" variant="danger" disabled={disabled} onBlur={() => setAsked(false)} onClick={() => (asked ? onClick() : setAsked(true))}>{asked ? sure : children}</Button>
}

/** What something in a list is called, with more about it below. */
export function Entry({ name, minWidth = 180, children }: { name: ReactNode; minWidth?: number; children: ReactNode }) {
  return (
    <div style={{ flex: 1, minWidth }}>
      <div style={{ ...title, fontSize: '0.86rem', overflowWrap: 'anywhere' }}>{name}</div>
      <div style={{ ...text, fontSize: '0.74rem', overflowWrap: 'anywhere' }}>{children}</div>
    </div>
  )
}

export const DiscordLink = ({ url }: { url: string }) => <a href={url} target="_blank" rel="noreferrer" style={{ color: 'var(--text-gold)' }}>Open in Discord</a>

/** Words or phrases, with commas or lines between them. */
export function Words({ label, hint, value, onChange, disabled }: { label: string; hint?: string; value: string[]; onChange: (value: string[]) => void; disabled?: boolean }) {
  const [typed, setTyped] = useState(value.join(', '))
  return (
    <Textarea
      label={label}
      hint={hint}
      rows={2}
      value={typed}
      disabled={disabled}
      onChange={(e) => {
        setTyped(e.target.value)
        onChange(e.target.value.split(/[,\n]/).map((w) => w.trim()).filter(Boolean))
      }}
    />
  )
}

/** A regex, which needs premium. One that is already there can be taken out without it. */
export function RegexField({ value, onChange, premium, disabled, hint }: { value: string | null; onChange: (value: string | null) => void; premium: boolean; disabled?: boolean; hint: string }) {
  return (
    <Input
      label="Regex 🔮"
      hint={premium ? hint : 'Needs Tutla Premium.'}
      placeholder="discord\.gg/\w+"
      value={value ?? ''}
      maxLength={500}
      disabled={disabled || (!premium && !value)}
      onChange={(e) => onChange(e.target.value || null)}
    />
  )
}

const SIZES = { second: 1, minute: 60, hour: 3600, day: 86_400 } as const
type Unit = keyof typeof SIZES

/** An amount of time. `value` and the result count in `base`. */
export function Duration({ label, hint, value, onChange, base, units, disabled }: { label: string; hint?: string; value: number; onChange: (value: number) => void; base: Unit; units: Unit[]; disabled?: boolean }) {
  const size = (u: Unit) => SIZES[u] / SIZES[base]
  const [unit, setUnit] = useState<Unit>(() => [...units].reverse().find((u) => value >= size(u) && value % size(u) === 0) ?? units[0])
  const [typed, setTyped] = useState(String(value / size(unit)))
  const change = (t: string, u: Unit) => {
    setTyped(t)
    setUnit(u)
    onChange(Math.round(Number(t) * size(u)))
  }
  return (
    <div style={{ display: 'grid', gap: 8, gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', alignItems: 'start' }}>
      <Input label={label} hint={hint} type="number" min={0} value={typed} disabled={disabled} onChange={(e) => change(e.target.value, unit)} />
      <Select label="Unit" value={unit} disabled={disabled} options={units.map((u) => ({ value: u, label: `${u}s` }))} onChange={(e) => change(typed, e.target.value as Unit)} />
    </div>
  )
}

/** The message of a panel, which can start from an embed that was saved earlier. */
export function PanelMessage({ embeds, values, value, disabled, onChange }: { embeds: FeatureProps['embeds']; values: FeatureProps['values']; value: MessageSpec; disabled: boolean; onChange: (value: MessageSpec) => void }) {
  return (
    <>
      {embeds.length > 0 && (
        <div style={columns(220)}>
          <Pick
            label="Use a saved embed"
            value=""
            none="Choose one"
            options={embeds.map((e) => ({ value: String(e.id), label: e.name }))}
            disabled={disabled}
            onChange={(id) => {
              const found = embeds.find((e) => String(e.id) === id)
              if (found) onChange(found.message)
            }}
          />
        </div>
      )}
      <MessageEditor context="panel" values={values} value={value} disabled={disabled} onChange={onChange} />
    </>
  )
}

/** A list of small things that can be added, removed and put in order. */
export function Rows<T extends object>({ title: name, value: values, onChange, blank, add, max, disabled, children }: {
  title: string
  value: T[]
  onChange: (value: T[]) => void
  blank: () => T
  add: string
  max: number
  disabled?: boolean
  children: (value: T, fields: Fields<T>) => ReactNode
}) {
  // Every row keeps its own key, so what is typed in one moves along with it.
  const [keys, setKeys] = useState(() => values.map((_, i) => i))
  const reorder = <X,>(list: X[], from: number, to: number) => {
    const next = [...list]
    next.splice(to, 0, ...next.splice(from, 1))
    return next
  }
  const move = (from: number, to: number) => {
    setKeys(reorder(keys, from, to))
    onChange(reorder(values, from, to))
  }
  const remove = (at: number) => {
    setKeys(keys.filter((_, n) => n !== at))
    onChange(values.filter((_, n) => n !== at))
  }
  return (
    <div style={{ ...stack, gap: 10 }}>
      <span style={fieldLabel}>{name}</span>
      {values.map((v, i) => (
        <fieldset key={keys[i]} style={{ ...stack, gap: 10, border: '1px solid var(--border-1)', borderRadius: 'var(--radius-md)', padding: 12, margin: 0, minWidth: 0 }}>
          <legend style={fieldLabel}>{i + 1}</legend>
          {children(v, fieldsOf(v, (change) => onChange(values.map((old, n) => (n === i ? { ...old, ...change } : old))), !!disabled))}
          <div style={{ ...row, gap: 6 }}>
            <Button size="sm" variant="ghost" disabled={disabled || i === 0} aria-label={`Move ${i + 1} up`} onClick={() => move(i, i - 1)}>↑</Button>
            <Button size="sm" variant="ghost" disabled={disabled || i === values.length - 1} aria-label={`Move ${i + 1} down`} onClick={() => move(i, i + 1)}>↓</Button>
            <Button size="sm" variant="ghost" disabled={disabled} aria-label={`Remove ${i + 1}`} onClick={() => remove(i)}>Remove</Button>
          </div>
        </fieldset>
      ))}
      <div>
        <Button size="sm" variant="ghost" disabled={disabled || values.length >= max} onClick={() => {
          setKeys([...keys, Math.max(-1, ...keys) + 1])
          onChange([...values, blank()])
        }}>{add}</Button>
      </div>
    </div>
  )
}

/** An emoji, typed or picked from the server's own. */
export function EmojiField({ value, emojis, onChange, disabled, required = false }: { value: string; emojis: Option[]; onChange: (value: string) => void; disabled?: boolean; required?: boolean }) {
  const own = emojis.some((e) => e.value === value)
  return (
    <>
      <Input label={required ? 'Emoji' : 'Emoji (optional)'} placeholder="⭐" value={own ? (emojis.find((e) => e.value === value)?.label ?? '') : value} disabled={disabled || own} onChange={(e) => onChange(e.target.value)} />
      {emojis.length > 0 && <Pick label="Or one of the server's" value={own ? value : ''} options={emojis} none="Standard emoji" disabled={disabled} onChange={onChange} />}
    </>
  )
}

export const OffBadge = ({ on }: { on: boolean }) => (on ? null : <Badge variant="outline">Off</Badge>)

export const channelName = (channels: Option[], id: string | null) => channels.find((c) => c.value === id)?.label ?? 'a deleted channel'

/** "1 role", "2 roles" */
export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en')} ${n === 1 ? one : many}`

/** "3 Feb, 14:30 UTC" */
export const when = (iso: string) => `${new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' })} UTC`

/** "3 hours", "90 seconds" */
export function spell(value: number, base: Unit): string {
  const seconds = value * SIZES[base]
  const unit = (['day', 'hour', 'minute', 'second'] as Unit[]).find((u) => seconds >= SIZES[u] && seconds % SIZES[u] === 0) ?? 'second'
  return plural(seconds / SIZES[unit], unit)
}
