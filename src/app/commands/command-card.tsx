import { Badge, Panel } from '@tutla/design'
import type { CSSProperties } from 'react'
import type { CommandEntry } from './catalog'

const text: CSSProperties = { color: 'var(--text-body)', fontSize: '0.84rem', lineHeight: 1.7, margin: 0 }

/** One command. `link` goes to the page of the command, and `open` shows the options right away. */
export default function CommandCard({ c, link = false, open = false }: { c: CommandEntry; link?: boolean; open?: boolean }) {
  return (
    <Panel style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
        <h3 style={{ margin: '0 6px 0 0', fontSize: '1rem', fontWeight: 800, color: 'var(--text-strong)' }}>
          {link && !c.staff ? <a href={`/commands/${c.name.split(' ')[0]}`} style={{ color: 'inherit' }}>/{c.name}</a> : `/${c.name}`}
        </h3>
        {c.premium && <Badge>Premium</Badge>}
        {c.account && !c.staff && <Badge variant="outline">Tutla account</Badge>}
        {c.staff && <Badge variant="outline" tone="error">Bot staff</Badge>}
        {!c.inDMs && <Badge variant="outline" tone="muted">Servers only</Badge>}
      </div>

      <p style={text}>{c.explanation}</p>
      {c.permission && <p style={{ ...text, fontSize: '0.76rem', color: 'var(--text-muted)' }}>Needs permission: {c.permission}</p>}

      <code
        style={{
          fontFamily: 'var(--font-mono)',
          fontSize: '0.78rem',
          lineHeight: 1.7,
          color: 'var(--text-gold-soft)',
          background: 'rgba(205,177,127,0.08)',
          border: '1px solid var(--border-1)',
          borderRadius: 'var(--radius-sm)',
          padding: '8px 12px',
          overflowWrap: 'anywhere',
        }}
      >
        /{c.name}
        {c.options.map((o) => (
          <span key={o.name} style={o.required ? undefined : { color: 'var(--text-muted)' }}>
            {' '}
            {o.required ? `<${o.name}>` : `[${o.name}]`}
          </span>
        ))}
      </code>

      {c.options.length > 0 && (
        <details open={open}>
          <summary style={{ cursor: 'pointer', fontSize: '0.74rem', color: 'var(--text-muted)' }}>
            {c.options.length} {c.options.length === 1 ? 'option' : 'options'}
          </summary>
          <dl style={{ margin: '12px 0 0', display: 'flex', flexDirection: 'column', gap: 10 }}>
            {c.options.map((o) => (
              <div key={o.name}>
                <dt style={{ fontSize: '0.78rem', color: 'var(--text-primary)', fontWeight: 700 }}>
                  {o.name}{' '}
                  <span style={{ fontWeight: 400, color: 'var(--text-muted)' }}>
                    {o.type}, {o.required ? 'required' : 'optional'}
                  </span>
                </dt>
                <dd style={{ ...text, fontSize: '0.78rem' }}>
                  {o.description}
                  {o.choices.length > 0 && <> (choices: {o.choices.join(', ')})</>}
                </dd>
              </div>
            ))}
          </dl>
        </details>
      )}
    </Panel>
  )
}
