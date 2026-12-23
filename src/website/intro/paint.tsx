import type { ReactNode } from 'react'

// The colours and shapes that the things of the intro share. Only colours of the theme.

export const INK = '#22170f'
export const BROWN = '#5f442f'
export const WOOD = '#91653d'
export const GOLD = '#bb9254'
export const TAN = '#cdb17f'
export const SAND = '#e7ddc1'
export const CREAM = '#faf8f2'

/** The outline of everything, so that light things stand out from the light background. */
export const line = { stroke: INK, strokeWidth: 5, strokeLinejoin: 'round', strokeLinecap: 'round' } as const

/** The gradients, once for the whole stage. */
export const Gradients = () => (
  <defs>
    {([['sand', '#f4efe0', '#d8c599'], ['gold', '#e7ddc1', '#bb9254'], ['wood', '#ae7e48', '#755237'], ['dark', '#4a3323', '#22170f']] as const).map(([name, from, to]) => (
      <linearGradient key={name} id={`intro-${name}`} x2="1" y2="1"><stop stopColor={from} /><stop offset="1" stopColor={to} /></linearGradient>
    ))}
  </defs>
)
export const fill = (name: 'sand' | 'gold' | 'wood' | 'dark') => `url(#intro-${name})`

export function Label({ x = 0, y = 0, size = 20, colour = INK, children }: { x?: number; y?: number; size?: number; colour?: string; children: ReactNode }) {
  return <text x={x} y={y} fontSize={size} fontWeight={800} fill={colour} textAnchor="middle" dominantBaseline="central" letterSpacing="-0.02em">{children}</text>
}

/** A button like the ones in Discord, in the colours of the intro. */
export function Button({ width, dark = true, children }: { width: number; dark?: boolean; children: ReactNode }) {
  return (
    <>
      <rect x={-width / 2} y={-25} width={width} height={50} rx={12} fill={dark ? fill('dark') : fill('sand')} {...line} strokeWidth={4} />
      <Label size={21} colour={dark ? CREAM : INK}>{children}</Label>
    </>
  )
}

/** A rubber stamp, held at its handle. */
export const Stamp = () => (
  <g>
    <path d="M-15 -14h30l-5 44h-20Z" fill={fill('wood')} {...line} />
    <rect x={-46} y={28} width={92} height={24} rx={6} fill={fill('gold')} {...line} />
    <rect x={-40} y={52} width={80} height={9} rx={3} fill={INK} />
  </g>
)

/** What a stamp leaves behind. */
export const Stamped = ({ width, children }: { width: number; children: ReactNode }) => (
  <g transform="rotate(-9)">
    <rect x={-width / 2} y={-19} width={width} height={38} rx={7} fill={CREAM} fillOpacity={0.85} stroke={WOOD} strokeWidth={5} />
    <Label size={22} colour={WOOD}>{children}</Label>
  </g>
)
