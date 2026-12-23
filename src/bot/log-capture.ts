/** Keeps the last console lines in memory, for /panel log and the admin panel. */

const MAX_LINES = 300

const g = globalThis as unknown as { __tutlaLogCapture?: boolean; __tutlaLogLines?: string[] }
/** Global, because Next.js gives the website a copy of this module of its own. */
const lines = (g.__tutlaLogLines ??= [])

export function installLogCapture() {
  if (g.__tutlaLogCapture) return
  g.__tutlaLogCapture = true

  for (const level of ['log', 'info', 'warn', 'error'] as const) {
    const original = console[level].bind(console)
    console[level] = (...args: unknown[]) => {
      const text = args
        .map((a) => (a instanceof Error ? a.stack ?? a.message : typeof a === 'string' ? a : JSON.stringify(a)))
        .join(' ')
      for (const line of text.split('\n')) {
        if (!line.trim()) continue
        lines.push(`[${new Date().toISOString().slice(11, 19)}] ${level.toUpperCase()} ${line}`)
        if (lines.length > MAX_LINES) lines.shift()
      }
      original(...args)
    }
  }
}

export function recentLogs(): string {
  return lines.join('\n')
}
