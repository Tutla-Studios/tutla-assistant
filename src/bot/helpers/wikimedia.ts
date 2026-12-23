import { fetchJson } from './http'

/** Wikimedia refuses requests that don't say what they come from. */
export const WIKI_HEADERS = { 'User-Agent': 'tutla-assistant (Discord bot)' }

interface CommonsFile {
  title?: string
  imageinfo?: { url?: string; thumburl?: string }[]
}

/** Search for files on Wikimedia Commons. With a width, they also have a `thumburl`. */
export async function searchCommons(query: string, limit: number, width?: number): Promise<CommonsFile[]> {
  const params = new URLSearchParams({
    action: 'query',
    format: 'json',
    generator: 'search',
    gsrsearch: query,
    gsrlimit: String(limit),
    gsrnamespace: '6',
    prop: 'imageinfo',
    iiprop: 'url',
    ...(width ? { iiurlwidth: String(width) } : {}),
  })
  const data = await fetchJson<{ query?: { pages?: Record<string, CommonsFile> } }>(`https://commons.wikimedia.org/w/api.php?${params}`, { headers: WIKI_HEADERS })
  return Object.values(data.query?.pages ?? {})
}
