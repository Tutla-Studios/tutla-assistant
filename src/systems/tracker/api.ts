/** The API of the Tutla devbase (tracker.tutla.net). Reading is open to everyone. */
import { CommandError } from '@/bot/helpers/errors'
import { cached } from '@/lib/database/redis'
import { trackerUrl } from '@/lib/site/urls'

export type ReportType = 'BUG' | 'IDEA'
export type ReportStatus = 'OPEN' | 'RESOLVED' | 'DISAPPROVED' | 'INTEGRATED'
export type Importance = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'

export interface Project {
  id: string
  name: string
  slug: string
  summary: string | null
  description: string | null
  logoUrl: string | null
  githubRepo: string | null
  links: { label: string; url: string }[]
  isDiscontinued: boolean
  createdAt: string
}

/** With how many reports are open. */
export interface ProjectSummary extends Project {
  bugCount: number
  ideaCount: number
  featureCount: number
}

export interface Person {
  name: string
  username: string | null
  image?: string | null
}

export interface Report {
  id: string
  title: string
  description: string
  type: ReportType
  status: ReportStatus
  importance: Importance
  version: string | null
  authorName: string
  author?: Person | null
  createdAt: string
  updatedAt: string
  tags: { name: string }[]
  project?: { name: string; slug: string; logoUrl?: string | null }
  features?: { id: string; title: string }[]
}

export interface Comment {
  body: string
  createdAt: string
  author: Person
  authorIsAdmin: boolean
}

export interface Feature {
  id: string
  title: string
  description: string
  createdAt: string
  project?: { name: string; slug: string }
  originalIdea: { id: string; title: string } | null
}

export interface Version {
  name: string
  commitSha: string | null
  createdAt: string
}

export interface Commit {
  sha: string
  message: string
  date: string
  authorName: string
  authorLogin: string | null
  url: string
}

export interface Issue {
  id: string
  title: string
  body: string | null
  state: 'OPEN' | 'CLOSED'
  type: ReportType
  url: string
  createdAt: string
  closedAt: string | null
  labels: string[]
  authorName: string
}

export interface Release {
  tagName: string
  name: string
  url: string
  publishedAt: string | null
  prerelease: boolean
}

export interface ReportPage {
  reports: Report[]
  total: number
  page: number
  pages: number
}

/** The same names as in the address of the search page on the website. */
export const FILTERS = ['q', 'project', 'type', 'status', 'importance', 'version', 'tags', 'dateFrom', 'dateTo'] as const
export type Filters = Partial<Record<(typeof FILTERS)[number], string>>

export interface NewReport {
  projectSlug: string
  type: ReportType
  title: string
  description: string
  importance: Importance
  version?: string
  tags: string[]
  authorName: string
}

const UNAVAILABLE = "The Tutla tracker can't be reached right now. Try again in a minute."

/** Null when there is no such thing. */
async function request<T>(path: string, init?: RequestInit, timeout = 10_000): Promise<T | null> {
  let res: Response
  let body: { data?: T; error?: string } | null
  try {
    res = await fetch(`${trackerUrl()}/api/v1${path}`, { ...init, cache: 'no-store', signal: AbortSignal.timeout(timeout) })
    body = await res.json().catch(() => null)
  } catch (err) {
    console.warn('The tracker is unavailable:', err instanceof Error ? err.message : err)
    throw new CommandError(UNAVAILABLE)
  }
  if (res.ok && body?.data !== undefined) return body.data
  // An HTML 404 means the endpoint itself is missing.
  if (res.status === 404 && body?.error) return null
  if (res.status === 429) {
    console.warn('The tracker limited a request. DEVBASE_API_KEY has to be the same here and on the devbase.')
    throw new CommandError('The tracker is getting too many reports right now. Try again later.')
  }
  if (res.status === 400 && body?.error) throw new CommandError(`The tracker didn't accept that: ${body.error}`)
  console.error(`The tracker answered HTTP ${res.status} for ${path}`)
  throw new CommandError(UNAVAILABLE)
}

const query = (params: Record<string, string | number | undefined>) =>
  new URLSearchParams(Object.entries(params).flatMap(([k, v]) => (v === undefined || v === '' ? [] : [[k, String(v)]]))).toString()

const ofProject = (slug: string, what = '') => `/projects/${encodeURIComponent(slug)}${what}`

/** Every public project, the discontinued ones last. */
export const allProjects = () =>
  cached('tracker:projects', 60, async () => {
    const [current, old] = await Promise.all([request<ProjectSummary[]>('/projects', undefined, 2500), request<ProjectSummary[]>('/projects?discontinued=true', undefined, 2500)])
    return [...(current ?? []), ...(old ?? [])]
  })

export async function getProject(slug: string): Promise<Project | null> {
  // Links are text here, and a list in the list of projects.
  const project = await request<Omit<Project, 'links'> & { links: string | null }>(ofProject(slug))
  if (!project) return null
  let links: Project['links'] = []
  try {
    links = JSON.parse(project.links ?? '[]')
  } catch {}
  return { ...project, links }
}

export const searchReports = (filters: Filters, page = 1, limit = 8, timeout?: number) =>
  request<ReportPage>(`/search?${query({ ...filters, page, limit })}`, undefined, timeout).then((found) => found ?? { reports: [], total: 0, page: 1, pages: 0 })
export const getReport = (id: string) => request<Report>(`/reports/${encodeURIComponent(id)}`)
export const getComments = (id: string) => request<Comment[]>(`/reports/${encodeURIComponent(id)}/comments`)
export const getFeature = (id: string) => request<Feature>(`/features/${encodeURIComponent(id)}`)

// Null for the ones from GitHub also means that the project has no repository.
export const getFeatures = (slug: string) => request<Feature[]>(ofProject(slug, '/features'))
export const getVersions = (slug: string) => request<Version[]>(ofProject(slug, '/versions'))
export const getIssues = (slug: string) => request<Issue[]>(ofProject(slug, '/issues'))
export const getReleases = (slug: string) => request<Release[]>(ofProject(slug, '/releases'))
export const getCommits = (slug: string, page: number) => request<{ commits: Commit[]; hasMore: boolean }>(ofProject(slug, `/commits?page=${page}`))

/** Null when the project doesn't exist. */
export function createReport(report: NewReport): Promise<Report | null> {
  const key = process.env.DEVBASE_API_KEY
  return request<Report>('/reports', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(key ? { Authorization: `Bearer ${key}` } : {}) },
    body: JSON.stringify(report),
  })
}
