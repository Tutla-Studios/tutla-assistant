export const YTDLP = process.env.YTDLP_PATH || 'yt-dlp'

/** Common yt-dlp arguments. Put `--` before the URL so it can't be read as an option. */
export function ytdlpArgs(...args: string[]): string[] {
  return [
    '--ignore-config',
    '--no-warnings',
    '--quiet',
    // YouTube needs a JavaScript runtime, and the one running this is right here.
    '--js-runtimes', `node:${process.execPath}`,
    // For hosts YouTube asks to "confirm you're not a bot".
    ...(process.env.YTDLP_COOKIES ? ['--cookies', process.env.YTDLP_COOKIES] : []),
    ...args,
  ]
}
