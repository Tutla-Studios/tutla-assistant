/** The values a studio operation takes, read the same way from a slash command and from a modal. */
import { CommandError } from '@/bot/helpers/errors'
import { FONTS, parseHex } from '@/bot/helpers/images'

export const POSITIONS = [
  'top left', 'top', 'top right',
  'left', 'center', 'right',
  'bottom left', 'bottom', 'bottom right',
] as const

interface Base {
  /** Slash command option name. */
  name: string
  /** At most 45 characters, Discord's limit for a modal label. */
  label: string
  /** Without a default, leaving it empty means "not given". */
  required?: boolean
  /** Only in the slash command: modals hold 5 inputs. */
  slashOnly?: boolean
}

export type Param = Base &
  (
    | { kind: 'number'; min: number; max: number; default?: number }
    | { kind: 'text'; max: number; default?: string }
    /** A hex code or colour name. `clear` also allows "transparent". */
    | { kind: 'color'; clear?: boolean; default?: string }
    /** One of POSITIONS, or exact "x, y" pixels. */
    | { kind: 'position'; default?: string }
    | { kind: 'choice'; choices: readonly string[]; default?: string }
    | { kind: 'font'; default?: string }
    | { kind: 'image' }
  )

export const COLORS: Record<string, string> = {
  black: '#000000', white: '#ffffff', gray: '#808080', silver: '#c0c0c0', red: '#ff0000', maroon: '#800000', orange: '#ffa500', gold: '#ffd700',
  yellow: '#ffff00', olive: '#808000', lime: '#00ff00', green: '#008000', mint: '#98ffb3', teal: '#008080', cyan: '#00ffff', sky: '#87ceeb',
  blue: '#0000ff', navy: '#000080', purple: '#800080', violet: '#ee82ee', magenta: '#ff00ff', pink: '#ffc0cb', brown: '#8b4513', beige: '#f5f5dc',
}

export interface Color { r: number; g: number; b: number; alpha: number }

export function parseColor(text: string, clear = false): Color {
  const t = text.trim().toLowerCase()
  if (clear && (t === 'transparent' || t === 'none')) return { r: 0, g: 0, b: 0, alpha: 0 }
  const short = t.match(/^#?([0-9a-f])([0-9a-f])([0-9a-f])$/)
  const hex = COLORS[t] ?? (short ? short.slice(1).map((c) => c + c).join('') : t)
  if (!/^#?[0-9a-f]{6}$/.test(hex)) throw new CommandError(`\`${text.slice(0, 40)}\` isn't a colour. Use a name like \`red\`, or a hex code like \`#ff8800\`.`)
  return { ...parseHex(hex), alpha: 1 }
}

export const css = (c: Color, alpha = c.alpha) => `rgba(${c.r}, ${c.g}, ${c.b}, ${alpha})`

type Value = string | number | Buffer

export class Args {
  constructor(private readonly values: Record<string, Value | undefined>) {}

  has(name: string) {
    return this.values[name] !== undefined
  }
  num(name: string): number {
    return this.values[name] as number
  }
  /** Undefined when it was left empty. */
  maybe(name: string): number | undefined {
    return this.values[name] as number | undefined
  }
  str(name: string): string {
    return (this.values[name] as string | undefined) ?? ''
  }
  color(name: string): Color {
    return parseColor(this.str(name), true)
  }
  image(name: string): Buffer {
    return this.values[name] as Buffer
  }
}

/** Check one value. Undefined means it was left out. */
export function parseParam(p: Param, raw: string | number | null | undefined): string | number | undefined {
  const text = raw === null || raw === undefined ? '' : String(raw).trim()
  if (!text) {
    const fallback = 'default' in p ? p.default : undefined
    if (fallback === undefined && p.required) throw new CommandError(`${p.label} is required.`)
    return fallback
  }
  switch (p.kind) {
    case 'number': {
      const n = Number(text.replace(/(px|%|°)$/i, ''))
      if (!Number.isFinite(n) || n < p.min || n > p.max) throw new CommandError(`${p.label} has to be a number from ${p.min} to ${p.max}.`)
      return Math.round(n)
    }
    case 'color':
      parseColor(text, p.clear)
      return text
    case 'position': {
      const t = text.toLowerCase().replace(/[-_]/g, text.includes(',') ? '-' : ' ').replace('middle', 'center').replace('centre', 'center')
      if (!(POSITIONS as readonly string[]).includes(t) && !/^-?\d{1,5}\s*,\s*-?\d{1,5}$/.test(t)) {
        throw new CommandError(`\`${text.slice(0, 40)}\` isn't a position. Use one of ${POSITIONS.join(', ')}, or pixels like \`40, 120\`.`)
      }
      return t
    }
    case 'choice': {
      const found = p.choices.find((c) => c.toLowerCase() === text.toLowerCase())
      if (!found) throw new CommandError(`${p.label} has to be one of: ${p.choices.join(', ')}.`)
      return found
    }
    case 'font': {
      const found = FONTS.find((f) => f.toLowerCase() === text.toLowerCase())
      if (!found) throw new CommandError(`There's no font called \`${text.slice(0, 40)}\`. Available: ${FONTS.join(', ')}.`)
      return found
    }
    case 'text':
      // A slash command can't hold line breaks, so "\n" stands for one.
      return text.slice(0, p.max).replaceAll('\\n', '\n')
    case 'image':
      return undefined
  }
}

/** Where a w×h box goes in a W×H picture. */
export function place(position: string, W: number, H: number, w: number, h: number, margin = 0): { left: number; top: number } {
  const exact = position.match(/^(-?\d+)\s*,\s*(-?\d+)$/)
  if (exact) return { left: Number(exact[1]), top: Number(exact[2]) }
  const left = position.includes('left') ? margin : position.includes('right') ? W - w - margin : (W - w) / 2
  const top = position.includes('top') ? margin : position.includes('bottom') ? H - h - margin : (H - h) / 2
  return { left: Math.round(left), top: Math.round(top) }
}
