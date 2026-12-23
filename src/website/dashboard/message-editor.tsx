'use client'

import { Fragment, useRef, type CSSProperties, type ReactNode } from 'react'
import { Button, Checkbox, ColorPicker, Input, Textarea } from '@tutla/design'
import { emptyEmbed, LIMITS, type EmbedSpec, type MessageSpec } from '@/lib/messages/message-spec'
import { CONTEXTS, render, sampleValues, templateError, type TemplateContext, type Values } from '@/lib/messages/template'
import { columns, fieldLabel, row, stack, text } from './ui'

// ── preview ──────────────────────────────────────────────────────────────────

const BLUE = '#5aa9f7'

/** The parts of Discord's markdown people use most. Builds elements, never HTML. */
function inline(line: string, key = ''): ReactNode[] {
  const pattern = /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|\*\*(.+?)\*\*|__(.+?)__|~~(.+?)~~|`([^`]+)`|\*(.+?)\*|(https?:\/\/\S+)|([@#][a-z_][\w-]*)/gi
  const out: ReactNode[] = []
  let at = 0
  for (const m of line.matchAll(pattern)) {
    if (m.index > at) out.push(line.slice(at, m.index))
    const id = `${key}${m.index}`
    if (m[1]) out.push(<span key={id} style={{ color: BLUE }}>{m[1]}</span>)
    else if (m[3]) out.push(<strong key={id}>{inline(m[3], id)}</strong>)
    else if (m[4]) out.push(<u key={id}>{inline(m[4], id)}</u>)
    else if (m[5]) out.push(<s key={id}>{inline(m[5], id)}</s>)
    else if (m[6]) out.push(<code key={id} style={{ background: '#1e1f22', borderRadius: 4, padding: '0 4px', fontSize: '0.85em' }}>{m[6]}</code>)
    else if (m[7]) out.push(<em key={id}>{inline(m[7], id)}</em>)
    else if (m[8]) out.push(<span key={id} style={{ color: BLUE, overflowWrap: 'anywhere' }}>{m[8]}</span>)
    else out.push(<span key={id} style={{ background: 'rgba(88,101,242,0.3)', color: '#c9cdfb', borderRadius: 3, padding: '0 2px' }}>{m[9]}</span>)
    at = m.index + m[0].length
  }
  out.push(line.slice(at))
  return out
}

function Markdown({ children }: { children: string }) {
  return children.split('\n').map((line, i) => {
    const heading = line.match(/^(#{1,3}) (.+)/)
    const small = line.match(/^-# (.+)/)
    return (
      <Fragment key={i}>
        {heading ? <strong style={{ display: 'block', fontSize: ['1.4em', '1.2em', '1.05em'][heading[1].length - 1] }}>{inline(heading[2])}</strong>
          : small ? <span style={{ fontSize: '0.8em', color: '#949ba4' }}>{inline(small[1])}<br /></span>
          : <>{inline(line.replace(/^[-*] /, '• '))}<br /></>}
      </Fragment>
    )
  })
}

const isLink = (url: string) => /^https?:\/\/\S+$/.test(url)

// The pictures can be anywhere on the internet, so next/image can't load them.
const Picture = ({ src, style }: { src: string; style: CSSProperties }) =>
  // eslint-disable-next-line @next/next/no-img-element
  isLink(src) ? <img src={src} alt="" referrerPolicy="no-referrer" style={style} /> : null

/** How the message will look in Discord, with made-up values for the variables. */
export function Preview({ spec, values }: { spec: MessageSpec; values: Values }) {
  const fill = (t: string) => render(t, values)
  const e = spec.embed
  return (
    <div style={{ background: '#313338', color: '#dbdee1', borderRadius: 8, padding: 14, fontFamily: 'system-ui, sans-serif', fontSize: '0.9rem', lineHeight: 1.4, display: 'flex', gap: 12, overflowWrap: 'anywhere' }}>
      <div aria-hidden style={{ width: 36, height: 36, borderRadius: '50%', background: '#cdb17f', flexShrink: 0, display: 'grid', placeItems: 'center', color: '#1e1f22', fontWeight: 800 }}>T</div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontWeight: 600, color: '#f2f3f5' }}>
          Tutla Assistant <span style={{ background: '#5865f2', color: '#fff', fontSize: '0.62rem', borderRadius: 4, padding: '1px 5px', verticalAlign: 'middle' }}>APP</span>
        </div>
        {spec.content && <div><Markdown>{fill(spec.content)}</Markdown></div>}
        {e && (
          <div style={{ marginTop: 6, background: '#2b2d31', borderLeft: `4px solid ${e.color || '#1e1f22'}`, borderRadius: 4, padding: '10px 14px 12px', maxWidth: 480, display: 'flex', flexDirection: 'column', gap: 8, fontSize: '0.84rem' }}>
            <div style={{ display: 'flex', gap: 12 }}>
              <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
                {e.authorName && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600, color: '#f2f3f5' }}>
                    <Picture src={fill(e.authorIcon)} style={{ width: 22, height: 22, borderRadius: '50%' }} />
                    {fill(e.authorName)}
                  </div>
                )}
                {e.title && <div style={{ fontWeight: 700, fontSize: '0.98rem', color: e.url ? BLUE : '#f2f3f5' }}>{inline(fill(e.title))}</div>}
                {e.description && <div><Markdown>{fill(e.description)}</Markdown></div>}
              </div>
              <Picture src={fill(e.thumbnail)} style={{ width: 72, height: 72, borderRadius: 4, objectFit: 'cover', flexShrink: 0 }} />
            </div>
            {e.fields.length > 0 && (
              <div style={{ display: 'grid', gap: 8, gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
                {e.fields.map((f, i) => (
                  <div key={i} style={{ gridColumn: f.inline ? undefined : '1 / -1' }}>
                    <div style={{ fontWeight: 700, color: '#f2f3f5' }}>{inline(fill(f.name))}</div>
                    <div><Markdown>{fill(f.value)}</Markdown></div>
                  </div>
                ))}
              </div>
            )}
            <Picture src={fill(e.image)} style={{ maxWidth: '100%', maxHeight: 300, borderRadius: 4, alignSelf: 'flex-start' }} />
            {(e.footer || e.timestamp) && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.74rem' }}>
                <Picture src={fill(e.footerIcon)} style={{ width: 18, height: 18, borderRadius: '50%' }} />
                {[fill(e.footer), e.timestamp && 'Today at 14:30'].filter(Boolean).join(' • ')}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

// ── variables ────────────────────────────────────────────────────────────────

type TextBox = HTMLInputElement | HTMLTextAreaElement

/** Put text where the cursor is, in a way that React notices. */
function insert(box: TextBox, added: string) {
  const start = box.selectionStart ?? box.value.length
  const next = box.value.slice(0, start) + added + box.value.slice(box.selectionEnd ?? start)
  if (box.maxLength > 0 && next.length > box.maxLength) return
  const proto = box instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
  Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(box, next)
  box.dispatchEvent(new Event('input', { bubbles: true }))
  box.focus()
  box.setSelectionRange(start + added.length, start + added.length)
}

/** Buttons that add a variable to the text box in here that was used last. */
export function WithVariables({ context, children }: { context: TemplateContext; children: ReactNode }) {
  const last = useRef<TextBox | null>(null)
  const area = useRef<HTMLDivElement>(null)
  return (
    <div
      style={stack}
      onFocusCapture={(e) => {
        const box = e.target as HTMLElement
        if (box instanceof HTMLTextAreaElement || (box instanceof HTMLInputElement && box.type === 'text')) last.current = box
      }}
    >
      <div ref={area} style={stack}>{children}</div>
      <details>
        <summary style={{ ...text, cursor: 'pointer', color: 'var(--text-gold)' }}>Variables</summary>
        <p style={{ ...text, margin: '8px 0' }}>
          These are replaced by what they stand for. Click one to add it where you were typing. If one can be empty, say what to use
          instead, like <code>{'${user.nickname || "friend"}'}</code>.
        </p>
        <div style={{ display: 'grid', gap: 6, gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 260px), 1fr))' }}>
          {CONTEXTS[context].map((v) => (
            <button
              key={v.name}
              type="button"
              // Keeps the cursor where it is.
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                const box = last.current?.isConnected ? last.current : area.current?.querySelector<TextBox>('textarea, input[type=text]')
                if (box) insert(box, `\${${v.name}}`)
              }}
              style={{ textAlign: 'left', background: 'var(--ink-surface)', border: '1px solid var(--border-1)', borderRadius: 'var(--radius-md)', padding: '7px 10px', cursor: 'pointer', fontFamily: 'var(--font-mono)', color: 'var(--text-muted)', fontSize: '0.7rem', lineHeight: 1.5 }}
            >
              <span style={{ color: 'var(--text-gold)', display: 'block' }}>{`\${${v.name}}`}</span>
              {v.description}
            </button>
          ))}
        </div>
      </details>
    </div>
  )
}

// ── editor ───────────────────────────────────────────────────────────────────

interface Props {
  value: MessageSpec
  onChange: (value: MessageSpec) => void
  context: TemplateContext
  disabled?: boolean
  /** Better samples than the made-up ones. */
  values?: Values
  label?: string
}

export function MessageEditor({ value, onChange, context, disabled, values, label = 'Message' }: Props) {
  const e = value.embed
  const set = (change: Partial<EmbedSpec>) => onChange({ ...value, embed: { ...(e ?? emptyEmbed()), ...change } })
  const box = (name: string, key: 'title' | 'url' | 'authorName' | 'authorIcon' | 'authorUrl' | 'footer' | 'footerIcon' | 'image' | 'thumbnail', max: number, placeholder?: string) => {
    const wrong = e ? templateError(e[key], context) : null
    return <Input label={name} value={e?.[key] ?? ''} maxLength={max} disabled={disabled} placeholder={placeholder} state={wrong ? 'error' : 'default'} hint={wrong} onChange={(x) => set({ [key]: x.target.value })} />
  }
  const wrongContent = templateError(value.content, context)
  const wrongDescription = e && templateError(e.description, context)
  // Not every message is about someone.
  const LINK = `https://… or \${${CONTEXTS[context].some((v) => v.name === 'user.avatar') ? 'user.avatar' : 'server.icon'}}`

  return (
    <div style={columns(340)}>
      <WithVariables context={context}>
        <Textarea
          label={label}
          rows={3}
          value={value.content}
          maxLength={LIMITS.content}
          disabled={disabled}
          state={wrongContent ? 'error' : 'default'}
          hint={wrongContent}
          onChange={(x) => onChange({ ...value, content: x.target.value })}
        />
        <Checkbox label="Embed" checked={!!e} disabled={disabled} onChange={(x) => onChange({ ...value, embed: x.target.checked ? emptyEmbed() : null })} />
        {e && (
          <>
            {box('Title', 'title', LIMITS.title)}
            <Textarea
              label="Description"
              rows={4}
              value={e.description}
              maxLength={LIMITS.description}
              disabled={disabled}
              state={wrongDescription ? 'error' : 'default'}
              hint={wrongDescription}
              onChange={(x) => set({ description: x.target.value })}
            />
            <div style={columns(210)}>
              <ColorPicker label="Colour" value={e.color || '#1e1f22'} disabled={disabled} onChange={(color) => set({ color })} />
              {box('Link of the title', 'url', LIMITS.url, 'https://…')}
              {box('Image', 'image', LIMITS.url, LINK)}
              {box('Small image', 'thumbnail', LIMITS.url, LINK)}
            </div>
            <details>
              <summary style={{ ...text, cursor: 'pointer' }}>Author and footer</summary>
              <div style={{ ...columns(210), marginTop: 10 }}>
                {box('Author', 'authorName', LIMITS.authorName)}
                {box("Author's icon", 'authorIcon', LIMITS.url, LINK)}
                {box("Author's link", 'authorUrl', LIMITS.url, 'https://…')}
                {box('Footer', 'footer', LIMITS.footer)}
                {box("Footer's icon", 'footerIcon', LIMITS.url, LINK)}
                <Checkbox label="Show the time" checked={e.timestamp} disabled={disabled} onChange={(x) => set({ timestamp: x.target.checked })} />
              </div>
            </details>
            {e.fields.map((f, i) => {
              const change = (c: Partial<typeof f>) => set({ fields: e.fields.map((old, n) => (n === i ? { ...old, ...c } : old)) })
              return (
                <fieldset key={i} style={{ ...stack, gap: 8, border: '1px solid var(--border-1)', borderRadius: 'var(--radius-md)', padding: 12, margin: 0, minWidth: 0 }}>
                  <legend style={fieldLabel}>Field {i + 1}</legend>
                  <Input aria-label={`Name of field ${i + 1}`} placeholder="Name" value={f.name} maxLength={LIMITS.fieldName} disabled={disabled} onChange={(x) => change({ name: x.target.value })} />
                  <Textarea aria-label={`Text of field ${i + 1}`} placeholder="Text" rows={2} value={f.value} maxLength={LIMITS.fieldValue} disabled={disabled} onChange={(x) => change({ value: x.target.value })} />
                  <div style={row}>
                    <Checkbox label="Next to other fields" checked={f.inline} disabled={disabled} onChange={(x) => change({ inline: x.target.checked })} />
                    <Button size="sm" variant="ghost" disabled={disabled} onClick={() => set({ fields: e.fields.filter((_, n) => n !== i) })}>Remove field {i + 1}</Button>
                  </div>
                </fieldset>
              )
            })}
            <div>
              <Button size="sm" variant="ghost" disabled={disabled || e.fields.length >= LIMITS.fields} onClick={() => set({ fields: [...e.fields, { name: '', value: '', inline: false }] })}>Add field</Button>
            </div>
          </>
        )}
      </WithVariables>
      {/* Below the navbar, so it stays in view next to a long form. */}
      <div style={{ ...stack, gap: 8, position: 'sticky', top: 90 }}>
        <span style={fieldLabel}>Preview</span>
        <Preview spec={value} values={{ ...sampleValues(context), ...values }} />
      </div>
    </div>
  )
}
