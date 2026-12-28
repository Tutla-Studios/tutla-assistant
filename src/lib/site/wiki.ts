/**
 * The Tutla Wiki's public API (wiki.tutla.net/api/v1), cached.
 *
 * The wiki allows 120 requests a minute per IP, and autocomplete has to answer
 * within three seconds, so everything that suggestions need (projects, page
 * trees, FAQs and the light index of every API reference) is kept in memory
 * and refreshed in the background. Searches and single entries are cached too.
 */
import { CommandError } from '@/bot/helpers/errors'

export const wikiUrl = () => (process.env.WIKI_URL || 'https://wiki.tutla.net').replace(/\/$/, '')

const HEADERS = { 'User-Agent': 'tutla-assistant (Discord bot; +https://assistant.tutla.net)', Accept: 'application/json' }
/** How long the suggestion data stays fresh before it is fetched again in the background. */
const INDEX_TTL = 30 * 60_000
const QUERY_TTL = 5 * 60_000
/** Stay well under the wiki's 120 a minute, since the bot shares its IP with nothing else that counts. */
const BUDGET = 90

// ─── Requests ────────────────────────────────────────────────────────────────

let windowStart = 0
let used = 0

function spend(): boolean {
  const now = Date.now()
  if (now - windowStart > 60_000) {
    windowStart = now
    used = 0
  }
  return ++used <= BUDGET
}

export class WikiUnavailableError extends CommandError {}

/** GET a path under /api/v1. Null when the wiki answers 404. */
async function api<T>(path: string): Promise<T | null> {
  if (!spend()) throw new WikiUnavailableError('The wiki is getting a lot of requests from me right now. Try again in a minute.')
  let res: Response
  try {
    res = await fetch(`${wikiUrl()}/api/v1${path}`, { headers: HEADERS, signal: AbortSignal.timeout(8_000) })
  } catch {
    throw new WikiUnavailableError("Couldn't reach the Tutla Wiki. Try again in a minute.")
  }
  if (res.status === 404) return null
  if (res.status === 429) throw new WikiUnavailableError('The wiki asked me to slow down. Try again in a minute.')
  if (!res.ok || !res.headers.get('content-type')?.includes('json')) {
    throw new WikiUnavailableError(`The Tutla Wiki didn't answer properly (HTTP ${res.status}). Try again in a minute.`)
  }
  return (await res.json()) as T
}

/** A value cached for `ttl`, fetched once however many ask for it at the same time. */
class Cached<T> {
  private value: T | undefined
  private at = 0
  private pending: Promise<T> | null = null
  constructor(private readonly load: () => Promise<T>, private readonly ttl: number) {}

  /** The freshest value. When the cached one is old, a stale one is still returned while a new one loads. */
  async get(): Promise<T> {
    const fresh = Date.now() - this.at < this.ttl
    if (this.value !== undefined && fresh) return this.value
    const loading = this.refresh()
    if (this.value !== undefined) return this.value
    return loading
  }

  /** What is cached, without fetching. */
  peek(): T | undefined {
    if (this.value === undefined || Date.now() - this.at >= this.ttl) void this.refresh().catch(() => null)
    return this.value
  }

  private refresh(): Promise<T> {
    this.pending ??= this.load()
      .then((v) => {
        this.value = v
        this.at = Date.now()
        return v
      })
      .finally(() => {
        this.pending = null
      })
    return this.pending
  }
}

/** A small cache of answers by key, for searches and single entries. */
class CachedMap<T> {
  private readonly items = new Map<string, { v: T; at: number }>()
  constructor(private readonly ttl: number, private readonly max = 300) {}
  async get(key: string, load: () => Promise<T>): Promise<T> {
    const hit = this.items.get(key)
    if (hit && Date.now() - hit.at < this.ttl) return hit.v
    const v = await load()
    if (this.items.size >= this.max) this.items.delete(this.items.keys().next().value!)
    this.items.set(key, { v, at: Date.now() })
    return v
  }
}

// ─── Shapes, as the wiki sends them ──────────────────────────────────────────

interface DocNode { name: string; path: string; isDir: boolean; children?: DocNode[] }

interface ApiProjectList { projects: { id: string; title: string; summary: string; url: string; faq: boolean; api_reference: string | null }[] }
interface ApiProject {
  id: string
  title: string
  summary: string
  url: string
  sidebar: DocNode[]
  faq: { question: string; answer: string }[]
  api_reference: { title: string; name: string; entries: number } | null
}
interface ApiIndex { project: string; title: string; entries: { id: string; name: string; kind?: string; signature?: string; summary: string; group: string; groupName: string; section?: string; url: string }[] }

export interface WikiSearchHit { title: string; summary: string; path: string; url: string }
export interface WikiPage { path: string; url: string; title: string; summary: string; markdown: string; edit_url?: string; moved_to?: string }
export interface WikiEntry {
  id: string
  name: string
  kind: string | null
  signature: string | null
  method: string | null
  path: string | null
  summary: string
  section: string | null
  params: { name: string; type?: string; description?: string; required?: boolean; default?: string }[]
  returns: { type?: string; description?: string } | null
  fields: { name: string; type?: string; description?: string }[]
  examples: { title?: string; language?: string; code: string }[]
  deprecated: boolean
  since: string | null
  markdown: string
  url: string
  project: string
  group: { id: string; name: string; url: string }
}

// ─── What suggestions are made from ──────────────────────────────────────────

export interface WikiProject { id: string; title: string; url: string; hasReference: boolean }
export interface WikiPageRef { project: string; projectTitle: string; title: string; path: string }
export interface WikiFaq { project: string; projectTitle: string; question: string; answer: string; slug: string; url: string }
export interface WikiRefEntry { project: string; projectTitle: string; id: string; name: string; kind?: string; signature?: string; summary: string; group: string; groupName: string; url: string }

export interface WikiIndex {
  projects: WikiProject[]
  pages: WikiPageRef[]
  faqs: WikiFaq[]
  entries: WikiRefEntry[]
}

/** The wiki's own heading slug (src/lib/nav.ts slugifyHeading), so FAQ links match its pages. */
const slugify = (s: string) => s.toLowerCase().trim().replace(/[^\w\s-]/g, '').replace(/\s+/g, '-')

const prettyName = (name: string) => name.replace(/\.mdx?$/, '').replace(/[-_]/g, ' ').replace(/^\w/, (c) => c.toUpperCase())

function flatten(nodes: DocNode[], project: WikiProject, out: WikiPageRef[]) {
  for (const n of nodes) {
    if (n.path && !n.isDir && !/^[a-z]+:/i.test(n.path)) out.push({ project: project.id, projectTitle: project.title, title: prettyName(n.name), path: n.path.startsWith('/') ? n.path : `/${n.path}` })
    if (n.children) flatten(n.children, project, out)
  }
}

async function loadIndex(): Promise<WikiIndex> {
  const list = await api<ApiProjectList>('/projects')
  if (!list) throw new WikiUnavailableError("The Tutla Wiki didn't list its projects.")
  const projects: WikiProject[] = list.projects.map((p) => ({ id: p.id, title: p.title, url: p.url, hasReference: Boolean(p.api_reference) }))
  const pages: WikiPageRef[] = []
  const faqs: WikiFaq[] = []
  const entries: WikiRefEntry[] = []
  await Promise.all(
    projects.map(async (p) => {
      const [detail, index] = await Promise.all([
        api<ApiProject>(`/projects/${encodeURIComponent(p.id)}`).catch(() => null),
        p.hasReference ? api<ApiIndex>(`/reference/${encodeURIComponent(p.id)}/index`).catch(() => null) : null,
      ])
      if (detail) {
        pages.push({ project: p.id, projectTitle: p.title, title: p.title, path: `/${p.id}` })
        flatten(detail.sidebar ?? [], p, pages)
        // The same numbering of repeated questions as the wiki's /how-do-i pages.
        const usedSlugs = new Set<string>()
        for (const { question, answer } of detail.faq ?? []) {
          let slug = slugify(question) || 'question'
          for (let n = 2; usedSlugs.has(slug); n++) slug = `${slugify(question)}-${n}`
          usedSlugs.add(slug)
          faqs.push({ project: p.id, projectTitle: p.title, question, answer, slug, url: `${wikiUrl()}/how-do-i/${p.id}/${slug}` })
        }
      }
      for (const e of index?.entries ?? []) {
        entries.push({ project: p.id, projectTitle: p.title, id: e.id, name: e.name, kind: e.kind, signature: e.signature, summary: e.summary, group: e.group, groupName: e.groupName, url: e.url.startsWith('http') ? e.url : `${wikiUrl()}${e.url}` })
      }
    }),
  )
  const seen = new Set<string>()
  return { projects, pages: pages.filter((p) => !seen.has(p.path) && seen.add(p.path)), faqs, entries }
}

const index = new Cached(loadIndex, INDEX_TTL)

/** Everything suggestions are made from. Fetched on first use, then kept fresh. */
export const wikiIndex = () => index.get()
/** The same, only if it is already loaded: autocomplete can't wait for the wiki. */
export const wikiIndexNow = () => index.peek()

// ─── Matching ────────────────────────────────────────────────────────────────

const words = (s: string) => s.toLowerCase().replace(/[^\w\s.#/-]/g, ' ').split(/\s+/).filter(Boolean)
const STOP = new Set(['how', 'do', 'i', 'a', 'an', 'the', 'to', 'can', 'is', 'my', 'in', 'of', 'for', 'and', 'what', 'does', 'it', 'on', 'with', 'you'])

const stem = (w: string) => (w.length > 4 ? w.replace(/(ing|ed|es|s)$/, '') : w)

/**
 * Scores `query` against the fields of an item: a full match of the main field
 * counts most, then a match at its start, then every word found somewhere.
 * Zero when a meaningful word of the query is missing.
 */
export function score(query: string, main: string, ...rest: (string | undefined)[]): number {
  const q = query.toLowerCase().trim()
  if (!q) return 1
  const name = main.toLowerCase()
  const hay = `${name} ${rest.filter(Boolean).join(' ').toLowerCase()}`
  const all = words(q)
  const meaningful = all.filter((w) => !STOP.has(w))
  const need = meaningful.length ? meaningful : all
  let hits = 0
  for (const w of need) {
    if (hay.includes(w)) hits++
    // Other forms of a word: "sending embeds" still finds "send an embed".
    else if (stem(w).length >= 3 && hay.includes(stem(w))) hits += 0.8
  }
  if (hits < need.length * 0.79 && !(need.length >= 3 && hits >= need.length - 1)) return 0
  let s = hits * 10
  if (name === q) s += 100
  else if (name.startsWith(q)) s += 50
  else if (name.includes(q)) s += 25
  for (const w of need) if (name.includes(w)) s += 5
  return s
}

export function best<T>(items: T[], query: string, fields: (t: T) => [string, ...(string | undefined)[]], limit = 25): T[] {
  return items
    .map((t) => ({ t, s: score(query, ...fields(t)) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s)
    .slice(0, limit)
    .map((x) => x.t)
}

// ─── Fetching ────────────────────────────────────────────────────────────────

const searches = new CachedMap<WikiSearchHit[]>(QUERY_TTL)
const pagesCache = new CachedMap<WikiPage | null>(INDEX_TTL)
const entriesCache = new CachedMap<WikiEntry | null>(INDEX_TTL)

/** The wiki's own full-text search. */
export const searchWiki = (q: string, limit = 10) =>
  searches.get(`${limit}:${q.toLowerCase()}`, async () => {
    const r = await api<{ results: WikiSearchHit[] }>(`/search?q=${encodeURIComponent(q.slice(0, 100))}&limit=${limit}`)
    return r?.results ?? []
  })

/** One page as Markdown, by its path such as "/tusk/install". */
export const wikiPage = (path: string) =>
  pagesCache.get(path.toLowerCase(), async () => {
    const clean = path.split('/').filter(Boolean).map(encodeURIComponent).join('/')
    return clean ? api<WikiPage>(`/pages/${clean}`) : null
  })

/** One API reference entry. */
export const wikiEntry = (project: string, group: string, id: string) =>
  entriesCache.get(`${project}/${group}/${id}`, () =>
    api<WikiEntry>(`/reference/${[project, group, id].map(encodeURIComponent).join('/')}`),
  )

// ─── Markdown to Discord ─────────────────────────────────────────────────────

/**
 * Wiki Markdown made fit for an embed: links made absolute, HTML and MDX
 * dropped, headings bolded, and cut at a paragraph near `max` characters.
 */
export function discordMarkdown(md: string, max = 1500): string {
  let text = md
    .replace(/^---\n[\s\S]*?\n---\n/, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/^\s*(import|export)\s.+$/gm, '')
    .replace(/<\/?[A-Za-z][^>]*>/g, '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\]\((\/[^)\s]*)\)/g, (_, p) => `](${wikiUrl()}${p})`)
    .replace(/\]\(#[^)\s]*\)/g, '](#)')
    .replace(/\[([^\]]+)\]\(#\)/g, '$1')
    .replace(/^#{1,6}\s+(.+)$/gm, '**$1**')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  if (text.length <= max) return text
  // Don't cut inside a code block.
  let cut = text.lastIndexOf('\n\n', max)
  if (cut < max / 2) cut = text.lastIndexOf('\n', max)
  if (cut < max / 2) cut = max
  text = text.slice(0, cut)
  if ((text.match(/```/g) ?? []).length % 2) text += '\n```'
  return `${text.trimEnd()}\n…`
}
