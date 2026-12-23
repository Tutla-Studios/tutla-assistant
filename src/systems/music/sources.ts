/** Finding songs: YouTube and Spotify search, and resolving links to both. */
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { cached } from '@/lib/database/redis'
import { CommandError } from '@/bot/helpers/errors'
import { youtubeId } from '@/bot/helpers/youtube'
import { ytdlpArgs, YTDLP } from './ytdlp'

export interface Track {
  title: string
  artist: string
  /** Seconds. Null for live streams and when unknown. */
  duration: number | null
  /** What to link to. */
  url: string
  thumbnail: string | null
  /** Spotify only hands out metadata, so its songs get this when they are about to play. */
  videoId: string | null
}

export type Source = 'youtube' | 'spotify'

const SEARCH_TTL = 60 * 60
export const MAX_LIST = 100

const run = promisify(execFile)

// ── YouTube ──────────────────────────────────────────────────────────────────

interface VideoRenderer {
  videoId: string
  title?: { runs?: { text: string }[] }
  ownerText?: { runs?: { text: string }[] }
  lengthText?: { simpleText?: string }
  thumbnail?: { thumbnails?: { url: string }[] }
}

const seconds = (clock: string | undefined) =>
  clock ? clock.split(':').reduce((total, part) => total * 60 + Number(part), 0) : null

function youtubeTrack(id: string, title: string, artist: string, duration: number | null): Track {
  return {
    title,
    artist,
    duration,
    url: `https://www.youtube.com/watch?v=${id}`,
    thumbnail: `https://i.ytimg.com/vi/${id}/mqdefault.jpg`,
    videoId: id,
  }
}

/** Search YouTube the way its own website does. Takes no API key and answers in well under a second. */
export function searchYouTube(query: string): Promise<Track[]> {
  return cached(`music:yt:${query.toLowerCase()}`, SEARCH_TTL, async () => {
    const res = await fetch('https://www.youtube.com/youtubei/v1/search?prettyPrint=false', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        query,
        params: 'EgIQAQ%3D%3D', // videos only
        context: { client: { clientName: 'WEB', clientVersion: '2.20260601.00.00', hl: 'en', gl: 'US' } },
      }),
      signal: AbortSignal.timeout(8000),
    })
    if (!res.ok) throw new CommandError("Couldn't search YouTube right now.")

    const videos: VideoRenderer[] = []
    const collect = (node: unknown) => {
      if (!node || typeof node !== 'object') return
      if ('videoRenderer' in node) videos.push(node.videoRenderer as VideoRenderer)
      else Object.values(node).forEach(collect)
    }
    collect(await res.json())
    return videos
      .filter((v) => v.videoId && v.title?.runs?.length)
      .map((v) =>
        youtubeTrack(
          v.videoId,
          v.title!.runs!.map((r) => r.text).join(''),
          v.ownerText?.runs?.[0]?.text ?? 'Unknown',
          seconds(v.lengthText?.simpleText),
        ),
      )
  })
}

async function youtubeVideo(id: string): Promise<Track> {
  // Searching for the ID finds the video with its length, which the oEmbed endpoint leaves out.
  const found = (await searchYouTube(id).catch(() => [])).find((t) => t.videoId === id)
  if (found) return found
  const res = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}`)
  if (!res.ok) throw new CommandError("That YouTube video doesn't exist, or is private.")
  const info = (await res.json()) as { title: string; author_name: string }
  return youtubeTrack(id, info.title, info.author_name, null)
}

async function youtubePlaylist(listId: string): Promise<Track[]> {
  const { stdout } = await run(
    YTDLP,
    ytdlpArgs('--flat-playlist', '--playlist-end', String(MAX_LIST), '-J', '--', `https://www.youtube.com/playlist?list=${listId}`),
    { timeout: 30_000, maxBuffer: 64 * 1024 * 1024 },
  ).catch((err) => {
    console.warn('yt-dlp playlist lookup failed:', err.stderr || err.message)
    throw new CommandError("Couldn't open that YouTube playlist. It may be private.")
  })
  const { entries = [] } = JSON.parse(stdout) as {
    entries?: { id: string; title: string | null; channel?: string; uploader?: string; duration?: number }[]
  }
  return entries
    .filter((e) => e.title && !/^\[(Private|Deleted) video\]$/.test(e.title))
    .map((e) => youtubeTrack(e.id, e.title!, e.channel ?? e.uploader ?? 'Unknown', e.duration ?? null))
}

// ── Spotify ──────────────────────────────────────────────────────────────────

const spotifyTrack = (id: string, title: string, artist: string, ms: number, thumbnail: string | null): Track => ({
  title,
  artist,
  duration: ms ? Math.round(ms / 1000) : null,
  url: `https://open.spotify.com/track/${id}`,
  thumbnail,
  videoId: null,
})

interface SpotifyEntity {
  name: string
  uri: string
  artists?: { name: string }[]
  duration?: number
  trackList?: { uri: string; title: string; subtitle: string; duration: number }[]
  visualIdentity?: { image?: { url: string }[] }
}

/** Read a track, album or playlist from its public embed page, which needs no API key. */
function spotifyLink(type: string, id: string): Promise<Track[]> {
  return cached(`music:sp:${type}:${id}`, SEARCH_TTL, async () => {
    const res = await fetch(`https://open.spotify.com/embed/${type}/${id}`, {
      headers: { 'User-Agent': 'Mozilla/5.0' },
      signal: AbortSignal.timeout(10_000),
    })
    const json = /<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/.exec(await res.text())?.[1]
    const entity: SpotifyEntity | undefined = json && JSON.parse(json).props?.pageProps?.state?.data?.entity
    if (!entity) throw new CommandError("Couldn't open that Spotify link. It may be private.")

    const cover = entity.visualIdentity?.image?.[0]?.url ?? null
    if (type === 'track') {
      return [spotifyTrack(id, entity.name, entity.artists?.map((a) => a.name).join(', ') ?? '', entity.duration ?? 0, cover)]
    }
    return (entity.trackList ?? [])
      .filter((t) => t.uri.startsWith('spotify:track:'))
      .slice(0, MAX_LIST)
      .map((t) => spotifyTrack(t.uri.split(':')[2], t.title, t.subtitle.replaceAll('\u00a0', ' '), t.duration, cover))
  })
}

export const spotifySearchConfigured = () => !!(process.env.SPOTIFY_CLIENT_ID && process.env.SPOTIFY_CLIENT_SECRET)

function spotifyToken(): Promise<string> {
  return cached('music:sp:token', 50 * 60, async () => {
    const basic = Buffer.from(`${process.env.SPOTIFY_CLIENT_ID}:${process.env.SPOTIFY_CLIENT_SECRET}`).toString('base64')
    const res = await fetch('https://accounts.spotify.com/api/token', {
      method: 'POST',
      headers: { Authorization: `Basic ${basic}`, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'grant_type=client_credentials',
    })
    if (!res.ok) throw new CommandError('Spotify rejected the bot (check SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET).')
    return ((await res.json()) as { access_token: string }).access_token
  })
}

export async function searchSpotify(query: string): Promise<Track[]> {
  if (!spotifySearchConfigured()) {
    throw new CommandError("Spotify search isn't set up on this bot. Paste a Spotify link instead, or search YouTube.")
  }
  return cached(`music:spsearch:${query.toLowerCase()}`, SEARCH_TTL, async () => {
    const res = await fetch(`https://api.spotify.com/v1/search?${new URLSearchParams({ q: query, type: 'track', limit: '10' })}`, {
      headers: { Authorization: `Bearer ${await spotifyToken()}` },
      signal: AbortSignal.timeout(8000),
    })
    if (!res.ok) throw new CommandError("Couldn't search Spotify right now.")
    const { tracks } = (await res.json()) as {
      tracks: { items: { id: string; name: string; duration_ms: number; artists: { name: string }[]; album: { images: { url: string }[] } }[] }
    }
    return tracks.items.map((t) =>
      spotifyTrack(t.id, t.name, t.artists.map((a) => a.name).join(', '), t.duration_ms, t.album.images[0]?.url ?? null),
    )
  })
}

// ── both ─────────────────────────────────────────────────────────────────────

export const search = (query: string, source: Source) => (source === 'spotify' ? searchSpotify(query) : searchYouTube(query))

/** Turn what the user typed into songs: a link to a song or a list, or the best search result. */
export async function resolve(input: string, source: Source): Promise<Track[]> {
  const text = input.trim()
  if (/^https?:\/\//i.test(text)) {
    let url: URL
    try {
      url = new URL(text)
    } catch {
      throw new CommandError("That link isn't valid.")
    }
    const host = url.hostname.replace(/^(www|m|music)\./, '')
    if (host === 'open.spotify.com') {
      const match = /\/(track|album|playlist)\/([A-Za-z0-9]+)/.exec(url.pathname)
      if (match) return spotifyLink(match[1], match[2])
    }
    if (host === 'youtube.com' || host === 'youtu.be') {
      const id = youtubeId(text)
      // A video opened from a playlist means that video, not the whole list.
      if (id && /^[\w-]{11}$/.test(id)) return [await youtubeVideo(id)]
      const list = url.searchParams.get('list')
      if (list && /^[\w-]+$/.test(list)) return youtubePlaylist(list)
    }
    throw new CommandError('Only YouTube and Spotify links work: songs, albums and playlists.')
  }
  const [best] = await search(text, source)
  if (!best) throw new CommandError(`Nothing found for "${text.slice(0, 100)}".`)
  return [best]
}

/** The YouTube video to stream for a track. Spotify songs are matched by name and length. */
export async function videoFor(track: Track): Promise<string> {
  if (track.videoId) return track.videoId
  const results = await searchYouTube(`${track.artist} - ${track.title}`)
  const close = track.duration === null ? undefined : results.find((r) => r.duration !== null && Math.abs(r.duration - track.duration!) <= 5)
  const match = close ?? results[0]
  if (!match?.videoId) throw new CommandError(`Couldn't find "${track.title}" on YouTube.`)
  track.videoId = match.videoId
  return match.videoId
}
