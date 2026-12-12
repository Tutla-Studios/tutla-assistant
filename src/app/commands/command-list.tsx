'use client'

import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { Badge, Button, CategoryBar, EmptyState, Eyebrow, Input, Panel } from '@tutla/design'
import { SiteFooter, SiteNavbar } from '../site'
import { wrap } from '../wrap'
import { IconSearch, IconTerminal } from '../icons'
import type { CommandEntry } from './catalog'

const ALL = 'All'
const ACCESS = [ALL, 'Free', 'Premium', 'Needs account', 'Staff']
const WHERE = ['Servers', 'DMs']

interface Filters {
  q: string
  category: string
  access: string
  where: string
}

const DEFAULTS: Filters = { q: '', category: ALL, access: ALL, where: 'Servers' }

const text: CSSProperties = { color: 'var(--text-body)', fontSize: '0.84rem', lineHeight: 1.7, margin: 0 }

const filterLabel: CSSProperties = {
  fontSize: '0.66rem',
  fontWeight: 700,
  textTransform: 'uppercase',
  letterSpacing: '0.18em',
  color: 'var(--text-muted)',
}

/** Every search word has to appear somewhere in the command. A leading slash is ignored. */
function matchesQuery(c: CommandEntry, q: string): boolean {
  const haystack = [c.name, c.explanation, c.category, ...c.options.map((o) => `${o.name} ${o.description}`)]
    .join(' ')
    .toLowerCase()
  return q
    .toLowerCase()
    .split(/\s+/)
    .map((w) => w.replace(/^\//, ''))
    .every((w) => haystack.includes(w))
}

function matchesFilters(c: CommandEntry, f: Filters): boolean {
  if (f.category !== ALL && c.category !== f.category) return false
  if (f.access === 'Free' && (c.premium || c.staff)) return false
  if (f.access === 'Premium' && !c.premium) return false
  if (f.access === 'Needs account' && !c.account) return false
  if (f.access === 'Staff' && !c.staff) return false
  if (f.where === 'DMs' && !c.inDMs) return false
  return matchesQuery(c, f.q)
}

function FilterGroup({ label, options, active, onChange }: { label: string; options: string[]; active: string; onChange: (v: string) => void }) {
  return (
    <div role="group" aria-label={label} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <span style={filterLabel}>{label}</span>
      <CategoryBar categories={options} active={active} onChange={onChange} />
    </div>
  )
}

function CommandCard({ c }: { c: CommandEntry }) {
  return (
    <Panel style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
        <h3 style={{ margin: '0 6px 0 0', fontSize: '1rem', fontWeight: 800, color: 'var(--text-strong)' }}>/{c.name}</h3>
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
        <details>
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

export default function CommandList({ commands, clientId, initial }: { commands: CommandEntry[]; clientId: string; initial: Filters }) {
  const categories = useMemo(() => [ALL, ...new Set(commands.map((c) => c.category))], [commands])

  const [filters, setFilters] = useState<Filters>(() => {
    const valid = (value: string, options: string[]) => (options.includes(value) ? value : options[0])
    return {
      q: initial.q,
      category: valid(initial.category, categories),
      access: valid(initial.access, ACCESS),
      where: valid(initial.where, WHERE),
    }
  })
  const set = (patch: Partial<Filters>) => setFilters((f) => ({ ...f, ...patch }))

  // Keep the URL in step, so a search can be shared or reloaded.
  useEffect(() => {
    const params = new URLSearchParams()
    for (const key of ['q', 'category', 'access', 'where'] as const) {
      if (filters[key] !== DEFAULTS[key]) params.set(key, filters[key])
    }
    const query = params.toString()
    const timer = setTimeout(() => {
      window.history.replaceState(null, '', query ? `/commands?${query}` : '/commands')
    }, 250)
    return () => clearTimeout(timer)
  }, [filters])

  const results = useMemo(() => commands.filter((c) => matchesFilters(c, filters)), [commands, filters])
  const sections = useMemo(() => {
    const map = new Map<string, CommandEntry[]>()
    for (const c of results) map.set(c.category, [...(map.get(c.category) ?? []), c])
    return [...map]
  }, [results])

  const filtered = (Object.keys(DEFAULTS) as (keyof Filters)[]).some((k) => filters[k] !== DEFAULTS[k])
  const clear = <Button variant="ghost" size="sm" onClick={() => setFilters(DEFAULTS)}>Clear filters</Button>

  return (
    <>
      <SiteNavbar clientId={clientId} />

      <main style={{ flex: 1, position: 'relative', zIndex: 1, padding: '120px 0 72px', fontFamily: 'var(--font-mono)' }}>
        <div style={wrap}>
          <Eyebrow variant="gold" icon={<IconTerminal width={13} height={13} />} style={{ marginBottom: 12 }}>
            Reference
          </Eyebrow>
          <h1 style={{ color: '#fff', margin: 0, fontSize: 'var(--fs-h2)', fontWeight: 800, letterSpacing: 'var(--ls-heading)' }}>
            Commands
          </h1>
          <p style={{ ...text, margin: '12px 0 28px', maxWidth: '62ch' }}>
            Everything Tutla Assistant can do. In the usage lines, <span style={{ color: 'var(--text-gold-soft)' }}>&lt;option&gt;</span> is
            required and <span style={{ color: 'var(--text-muted)' }}>[option]</span> is optional.
          </p>

          <Panel style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            <Input
              type="search"
              aria-label="Search commands"
              placeholder="Search by name, description or option"
              prefix={<IconSearch width={15} height={15} />}
              value={filters.q}
              onChange={(e) => set({ q: e.target.value })}
            />
            <FilterGroup label="Category" options={categories} active={filters.category} onChange={(category) => set({ category })} />
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '20px 40px' }}>
              <FilterGroup label="Access" options={ACCESS} active={filters.access} onChange={(access) => set({ access })} />
              <FilterGroup label="Works in" options={WHERE} active={filters.where} onChange={(where) => set({ where })} />
            </div>
          </Panel>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 40, margin: '20px 0' }}>
            <span role="status" style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
              {filtered ? `${results.length} of ${commands.length} commands` : `${commands.length} commands`}
            </span>
            {filtered && results.length > 0 && clear}
          </div>

          {results.length === 0 && <EmptyState icon={<IconSearch />} action={clear}>No commands match your search.</EmptyState>}

          {sections.map(([category, list]) => (
            <section key={category} style={{ marginBottom: 40 }}>
              <h2 style={{ margin: '0 0 14px', fontSize: '1.15rem', fontWeight: 800, color: '#fff' }}>
                {category} <span style={{ fontSize: '0.78rem', fontWeight: 400, color: 'var(--text-muted)' }}>{list.length}</span>
              </h2>
              <div style={{ display: 'grid', gap: 14, alignItems: 'start', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 400px), 1fr))' }}>
                {list.map((c) => <CommandCard key={c.name} c={c} />)}
              </div>
            </section>
          ))}
        </div>
      </main>

      <SiteFooter />
    </>
  )
}
