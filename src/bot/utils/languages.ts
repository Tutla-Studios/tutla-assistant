/** Languages Google Translate supports, by its codes. */
const CODES =
  'af sq am ar hy as ay az bm eu be bn bho bs bg ca ceb ny zh-CN zh-TW co hr cs da dv doi nl en eo et ee tl fi fr fy gl ka de el gn gu ht ha haw iw hi hmn hu is ig ilo id ga it ja jw kn kk km rw gom ko kri ku ckb ky lo la lv ln lt lg lb mk mai mg ms ml mt mi mr mni-Mtei lus mn my ne no or om ps fa pl pt pa qu ro ru sm sa gd nso sr st sn sd si sk sl so es su sw sv tg ta tt te th ti ts tr tk ak uk ur ug uz vi cy xh yi yo zu'.split(' ')

// Codes Google spells its own way, and names the runtime doesn't have.
const NAMES: Record<string, string> = {
  iw: 'Hebrew', jw: 'Javanese', 'zh-CN': 'Chinese (Simplified)', 'zh-TW': 'Chinese (Traditional)', 'mni-Mtei': 'Meitei (Manipuri)',
  kri: 'Krio', lus: 'Mizo', gom: 'Konkani', ckb: 'Kurdish (Sorani)', ku: 'Kurdish (Kurmanji)', hmn: 'Hmong', doi: 'Dogri', nso: 'Sepedi', or: 'Odia', pa: 'Punjabi',
}
const ALIASES: Record<string, string> = { he: 'iw', jv: 'jw', zh: 'zh-CN', chinese: 'zh-CN', mandarin: 'zh-CN', fil: 'tl', tagalog: 'tl', farsi: 'fa', nb: 'no', burmese: 'my' }
const COMMON = ['en', 'es', 'fr', 'de', 'hi', 'ar', 'pt', 'ru', 'ja', 'ko', 'zh-CN', 'it', 'nl', 'tr', 'pl', 'uk', 'id', 'vi', 'ta', 'ml', 'bn', 'ur']

const names = new Intl.DisplayNames('en', { type: 'language' })

export const languageName = (code: string) => NAMES[code] ?? (CODES.includes(code) ? names.of(code)! : code)

const ORDERED = [...COMMON, ...CODES.filter((c) => !COMMON.includes(c)).sort((a, b) => languageName(a).localeCompare(languageName(b)))]

export function searchLanguages(typed: string): string[] {
  const query = typed.trim().toLowerCase()
  if (!query) return ORDERED
  const alias = ALIASES[query]
  const rank = (c: string) => {
    const name = languageName(c).toLowerCase()
    if (c.toLowerCase() === query || name === query || c === alias) return 0
    if (name.startsWith(query)) return 1
    return name.includes(query) ? 2 : 3
  }
  return ORDERED.map((c) => ({ c, r: rank(c) })).filter((x) => x.r < 3).sort((a, b) => a.r - b.r).map((x) => x.c)
}

/** A code from a code or a name. */
export function findLanguage(typed: string): string | undefined {
  const query = typed.trim().toLowerCase()
  return ALIASES[query] ?? CODES.find((c) => c.toLowerCase() === query || languageName(c).toLowerCase() === query)
}
