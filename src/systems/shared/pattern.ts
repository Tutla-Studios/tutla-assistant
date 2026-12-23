/**
 * Regular expressions written by server admins. JavaScript's own can be made to take forever on a short
 * message, which would freeze the bot for every server. RE2 can't, in exchange for having no
 * lookaheads, lookbehinds and backreferences.
 */
import { RE2JS } from 're2js'
import { SettingError } from '@/systems/settings/builder'

const FLAGS: Record<string, number> = { i: RE2JS.CASE_INSENSITIVE, m: RE2JS.MULTILINE, s: RE2JS.DOTALL, u: 0, g: 0 }

/** How big a pattern may get once its repeats are written out: `.{500}` counts as 500. The bigger, the slower. */
const MAX_SIZE = 600

const compiled = new Map<string, RE2JS>()

/** Read `pattern` or `/pattern/flags`. Without slashes it ignores case, like the other kinds of trigger. */
function compile(source: string): RE2JS {
  let pattern = compiled.get(source)
  if (!pattern) {
    const [, body, flags] = source.match(/^\/([^]+)\/([a-z]*)$/) ?? [null, source, 'i']
    const unknown = [...flags].find((f) => !(f in FLAGS))
    if (unknown) throw new SettingError(`"${unknown}" isn't a flag I know. Use i, m or s.`)
    pattern = RE2JS.compile(body, [...flags].reduce((all, f) => all | FLAGS[f], 0))
    if (compiled.size >= 1000) compiled.delete(compiled.keys().next().value!)
    compiled.set(source, pattern)
  }
  return pattern
}

/** Throws SettingError when a pattern can't be used. */
export function checkPattern(source: string): void {
  let pattern: RE2JS
  try {
    pattern = compile(source)
  } catch (err) {
    if (err instanceof SettingError) throw err
    const lookaround = /\(\?<?[=!]|\\[1-9]/.test(source) ? ' Lookaheads, lookbehinds and backreferences (like \\1) can\'t be used.' : ''
    // "error parsing regexp: missing closing ): `(?i)(`": the library puts our flags in front of the pattern.
    const reason = (err as Error).message.replace('error parsing regexp: ', '').replace(/`\(\?[ims]+\)/, '`').slice(0, 150)
    throw new SettingError(`That isn't a regex I can use: ${reason}.${lookaround}`)
  }
  if (pattern.programSize() > MAX_SIZE) throw new SettingError('That regex is too big. Use smaller numbers in { }, or + and *.')
  if (pattern.matcher('').find()) throw new SettingError('That regex also matches empty text, so it would answer every message. Make it need at least one character.')
}

/** The first match: where it ends, the whole match, and its groups. */
export function findPattern(source: string, text: string): { end: number; groups: string[] } | null {
  const matcher = compile(source).matcher(text)
  if (!matcher.find()) return null
  return { end: matcher.end(), groups: Array.from({ length: matcher.groupCount() + 1 }, (_, i) => matcher.group(i) ?? '') }
}
