/** Timezone maths with the runtime's own database, so nothing depends on an API being up. */

// The runtime lists some zones under names that were replaced long ago.
const RENAMED: Record<string, string> = {
  'Asia/Calcutta': 'Asia/Kolkata',
  'Asia/Katmandu': 'Asia/Kathmandu',
  'Asia/Rangoon': 'Asia/Yangon',
  'Asia/Saigon': 'Asia/Ho_Chi_Minh',
  'Europe/Kiev': 'Europe/Kyiv',
  'America/Buenos_Aires': 'America/Argentina/Buenos_Aires',
}

/** Names people use that aren't zones themselves. */
const ALIASES: Record<string, string> = {
  GMT: 'UTC', Z: 'UTC',
  IST: 'Asia/Kolkata', India: 'Asia/Kolkata', Mumbai: 'Asia/Kolkata', Delhi: 'Asia/Kolkata', Bangalore: 'Asia/Kolkata', Chennai: 'Asia/Kolkata',
  EST: 'America/New_York', EDT: 'America/New_York', ET: 'America/New_York', Boston: 'America/New_York', Miami: 'America/New_York', Washington: 'America/New_York',
  CST: 'America/Chicago', CDT: 'America/Chicago', CT: 'America/Chicago', Texas: 'America/Chicago', Houston: 'America/Chicago', Dallas: 'America/Chicago',
  MST: 'America/Denver', MDT: 'America/Denver', MT: 'America/Denver',
  PST: 'America/Los_Angeles', PDT: 'America/Los_Angeles', PT: 'America/Los_Angeles', California: 'America/Los_Angeles', 'San Francisco': 'America/Los_Angeles', Seattle: 'America/Los_Angeles',
  UK: 'Europe/London', England: 'Europe/London', BST: 'Europe/London', Manchester: 'Europe/London',
  CET: 'Europe/Paris', CEST: 'Europe/Paris', France: 'Europe/Paris', Germany: 'Europe/Berlin', Munich: 'Europe/Berlin', Spain: 'Europe/Madrid', Italy: 'Europe/Rome', Netherlands: 'Europe/Amsterdam', Poland: 'Europe/Warsaw',
  MSK: 'Europe/Moscow', Russia: 'Europe/Moscow', Turkey: 'Europe/Istanbul',
  GST: 'Asia/Dubai', UAE: 'Asia/Dubai', 'Abu Dhabi': 'Asia/Dubai', 'Saudi Arabia': 'Asia/Riyadh', PKT: 'Asia/Karachi', Pakistan: 'Asia/Karachi', Bangladesh: 'Asia/Dhaka', Nepal: 'Asia/Kathmandu',
  China: 'Asia/Shanghai', Beijing: 'Asia/Shanghai', SGT: 'Asia/Singapore', HKT: 'Asia/Hong_Kong', Vietnam: 'Asia/Ho_Chi_Minh', Thailand: 'Asia/Bangkok', Philippines: 'Asia/Manila', Indonesia: 'Asia/Jakarta',
  JST: 'Asia/Tokyo', Japan: 'Asia/Tokyo', Osaka: 'Asia/Tokyo', KST: 'Asia/Seoul', Korea: 'Asia/Seoul',
  AEST: 'Australia/Sydney', AEDT: 'Australia/Sydney', Canberra: 'Australia/Sydney', NZST: 'Pacific/Auckland', NZDT: 'Pacific/Auckland', 'New Zealand': 'Pacific/Auckland',
  Brazil: 'America/Sao_Paulo', Mexico: 'America/Mexico_City', Canada: 'America/Toronto', Egypt: 'Africa/Cairo', Nigeria: 'Africa/Lagos', Kenya: 'Africa/Nairobi', 'South Africa': 'Africa/Johannesburg',
}

const COMMON = ['UTC', 'Asia/Kolkata', 'America/New_York', 'America/Los_Angeles', 'America/Chicago', 'Europe/London', 'Europe/Paris', 'Europe/Berlin', 'Asia/Dubai', 'Asia/Tokyo', 'Asia/Shanghai', 'Asia/Singapore', 'Australia/Sydney', 'America/Sao_Paulo']

export const ZONES = [...new Set([...COMMON, ...Intl.supportedValuesOf('timeZone').map((z) => RENAMED[z] ?? z)])]

const clean = (s: string) => s.trim().toLowerCase().replaceAll('_', ' ')

/** Find a zone by name, city or abbreviation. */
export function findZone(typed: string): string | undefined {
  const query = clean(typed)
  const alias = Object.keys(ALIASES).find((a) => clean(a) === query)
  if (alias) return ALIASES[alias]
  return (
    ZONES.find((z) => clean(z) === query) ??
    ZONES.find((z) => clean(z.split('/').at(-1)!) === query) ??
    RENAMED[typed.trim()]
  )
}

export function searchZones(typed: string): string[] {
  const query = clean(typed)
  if (!query) return ZONES
  const viaAlias = Object.entries(ALIASES).filter(([a]) => clean(a).startsWith(query)).map(([, z]) => z)
  const rank = (z: string) => {
    if (clean(z) === query) return 0
    if (z.split('/').some((part) => clean(part).startsWith(query))) return 2
    return clean(z).includes(query) ? 3 : 4
  }
  const named = ZONES.map((z) => ({ z, r: viaAlias.includes(z) ? 1 : rank(z) })).filter((x) => x.r < 4)
  return named.sort((a, b) => a.r - b.r).map((x) => x.z)
}

interface LocalTime { year: number; month: number; day: number; hour: number; minute: number; second: number }

function localTime(at: Date, zone: string): LocalTime {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric',
  }).formatToParts(at)
  const get = (type: string) => Number(parts.find((p) => p.type === type)!.value)
  return { year: get('year'), month: get('month'), day: get('day'), hour: get('hour'), minute: get('minute'), second: get('second') }
}

const asUtc = (t: LocalTime) => Date.UTC(t.year, t.month - 1, t.day, t.hour, t.minute, t.second)

/** The zone's offset from UTC at a moment, in milliseconds. */
const offset = (at: Date, zone: string) => asUtc(localTime(at, zone)) - Math.floor(at.getTime() / 1000) * 1000

/** "UTC+5:30" */
export function offsetLabel(at: Date, zone: string): string {
  const minutes = Math.round(offset(at, zone) / 60_000)
  const abs = Math.abs(minutes)
  return `UTC${minutes < 0 ? '-' : '+'}${Math.floor(abs / 60)}${abs % 60 ? `:${String(abs % 60).padStart(2, '0')}` : ''}`
}

/**
 * Understands "now", "14:30", "2:30pm", "2024-01-03" and "2024-1-3 14:30:00", as wall-clock time in
 * `zone`. Null when it isn't a real date and time.
 */
export function parseInZone(typed: string, zone: string, now = new Date()): Date | null {
  const text = typed.trim().toLowerCase()
  if (text === 'now' || text === '') return now
  const m = /^(?:(\d{4})[-/.](\d{1,2})[-/.](\d{1,2}))?(?:[t\s,]*(\d{1,2})(?::(\d{1,2}))?(?::(\d{1,2}))?\s*(am|pm)?)?$/.exec(text)
  if (!m || (!m[1] && !m[4])) return null
  // A bare number such as "14" is too vague to be a time.
  if (!m[1] && !m[5] && !m[7]) return null

  const today = localTime(now, zone)
  let hour = Number(m[4] ?? 0)
  if (m[7]) {
    if (hour < 1 || hour > 12) return null
    hour = (hour % 12) + (m[7] === 'pm' ? 12 : 0)
  }
  const t: LocalTime = {
    year: Number(m[1] ?? today.year), month: Number(m[2] ?? today.month), day: Number(m[3] ?? today.day),
    hour, minute: Number(m[5] ?? 0), second: Number(m[6] ?? 0),
  }
  const wall = asUtc(t)
  const check = new Date(wall)
  if (check.getUTCMonth() + 1 !== t.month || check.getUTCDate() !== t.day || t.hour > 23 || t.minute > 59 || t.second > 59) return null

  // The offset depends on the moment, which depends on the offset. Twice is enough across DST changes.
  let at = new Date(wall - offset(new Date(wall), zone))
  at = new Date(wall - offset(at, zone))
  return at
}

/** "Wed, 3 Jan 2024, 14:30:00" */
export const formatInZone = (at: Date, zone: string) =>
  new Intl.DateTimeFormat('en-GB', {
    timeZone: zone, hourCycle: 'h23', weekday: 'short', year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).format(at)
