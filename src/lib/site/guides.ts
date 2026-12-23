/** Guides are posts on tutla.net/blog with the tags below. This site only links to them. */
import { cache } from 'react'
import { cacheGet, cacheSet } from '@/lib/database/redis'

const BLOG = 'https://tutla.net'
const TAGS = ['guide', 'tutla-assistant']
const KEY = 'website:guides'

export interface Guide {
  title: string
  summary: string
  url: string
  /** The other tags. A feature's slug puts the guide on the page of that feature too. */
  tags: string[]
}

interface Post {
  slug: string
  title: string
  summary?: string
  tags?: string[]
}

async function load(): Promise<Guide[]> {
  const posts: Post[] = []
  for (let page = 1, pages = 1; page <= pages && page <= 10; page++) {
    const res = await fetch(`${BLOG}/api/blogs?tag=${TAGS[1]}&limit=50&page=${page}`, { cache: 'no-store', signal: AbortSignal.timeout(3000) })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const data = (await res.json()) as { blogs: Post[]; totalPages: number }
    posts.push(...data.blogs)
    pages = data.totalPages
  }
  return posts
    .filter((p) => TAGS.every((t) => p.tags?.includes(t)))
    .map((p) => ({ title: p.title, summary: p.summary ?? '', url: `${BLOG}/blog/${encodeURIComponent(p.slug)}`, tags: (p.tags ?? []).filter((t) => !TAGS.includes(t)) }))
}

/** Every guide, newest first. None when the blog can't be reached: this site works without it. */
export const getGuides = cache(async (): Promise<Guide[]> => {
  const known = await cacheGet<Guide[]>(KEY)
  if (known) return known
  try {
    const guides = await load()
    await cacheSet(KEY, guides, 10 * 60)
    return guides
  } catch (err) {
    console.warn("Can't load the guides from the blog:", (err as Error).message)
    // Remembered for a moment, so that not every visitor waits for it.
    await cacheSet(KEY, [], 60)
    return []
  }
})
