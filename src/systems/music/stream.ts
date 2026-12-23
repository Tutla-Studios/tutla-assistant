/** Streams a YouTube video's audio. Nothing is stored: the song downloads as fast as it plays. */
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { Readable } from 'node:stream'
import type { ReadableStream } from 'node:stream/web'
import { createAudioResource, demuxProbe, type AudioResource } from '@discordjs/voice'
import { CommandError } from '@/bot/helpers/errors'
import { audioUrl } from '@/bot/helpers/youtube'
import { YTDLP, ytdlpArgs } from './ytdlp'

export interface AudioStream {
  resource: AudioResource
  /** Stop downloading. Safe to call more than once. */
  close(): void
}

const START_TIMEOUT_MS = 20_000

async function toResource(source: Readable, close: () => void): Promise<AudioStream> {
  // Skipping a song destroys the stream mid-read, which is not an error worth crashing for.
  source.on('error', () => null)
  // YouTube serves Opus in WebM, which goes to Discord as is. Anything else is converted by ffmpeg.
  const { stream, type } = await demuxProbe(source)
  return { resource: createAudioResource(stream, { inputType: type }), close }
}

async function fromYtdlp(videoId: string): Promise<AudioStream> {
  const child = spawn(
    YTDLP,
    ytdlpArgs(
      '--no-playlist',
      '-f', 'bestaudio[ext=webm][acodec=opus]/bestaudio/best',
      '-o', '-',
      '--', `https://www.youtube.com/watch?v=${videoId}`,
    ),
    { stdio: ['ignore', 'pipe', 'pipe'] },
  )
  let stderr = ''
  child.stderr.on('data', (chunk) => { stderr = (stderr + chunk).slice(-2000) })
  const close = () => {
    child.stdout.destroy()
    child.kill('SIGKILL')
  }

  const failed = new Promise<never>((_, reject) => {
    child.once('error', reject)
    child.once('close', () => reject(new Error(stderr.trim() || 'yt-dlp returned no audio')))
  })
  try {
    await Promise.race([once(child.stdout, 'readable', { signal: AbortSignal.timeout(START_TIMEOUT_MS) }), failed])
    failed.catch(() => null)
    // 'readable' also fires at the end of an empty stream.
    if (child.stdout.readableLength === 0) await failed
    return await toResource(child.stdout, close)
  } catch (err) {
    failed.catch(() => null)
    close()
    throw err
  }
}

/** The RapidAPI service /youtube uses, for when YouTube turns yt-dlp away. */
async function fromRapidApi(videoId: string): Promise<AudioStream> {
  const abort = new AbortController()
  const res = await fetch(await audioUrl(videoId), { signal: abort.signal })
  if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`)
  const body = Readable.fromWeb(res.body as ReadableStream)
  return toResource(body, () => {
    body.destroy()
    abort.abort()
  })
}

export async function openStream(videoId: string): Promise<AudioStream> {
  try {
    return await fromYtdlp(videoId)
  } catch (err) {
    console.warn(`yt-dlp could not stream ${videoId}:`, err instanceof Error ? err.message : err)
  }
  if (process.env.RAPID_API_KEY) {
    try {
      return await fromRapidApi(videoId)
    } catch (err) {
      console.warn(`RapidAPI could not stream ${videoId}:`, err instanceof Error ? err.message : err)
    }
  }
  throw new CommandError("YouTube wouldn't let me play that one.")
}
