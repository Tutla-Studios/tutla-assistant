import { COLOURS, during, FIST, mix, OPEN, span, wave, type Act, type Key, type Place } from '@/website/intro/motion'
import { CREAM, fill, GOLD, Label, line, WOOD } from '@/website/intro/paint'

export const Coin = () => <g><circle r={31} fill={fill('gold')} {...line} /><circle r={22} fill="none" stroke={WOOD} strokeWidth={3} /><Label size={19}>XP</Label></g>
export const Crown = () => <g><path d="M-58 28-70-32-32-6 0-50 32-6 70-32 58 28Z" fill={fill('gold')} {...line} />{[[-70, -36], [0, -54], [70, -36]].map(([x, y]) => <circle key={x} cx={x} cy={y} r={9} fill={CREAM} {...line} strokeWidth={4} />)}<path d="M-56 14H56" stroke={WOOD} strokeWidth={5} /></g>

// Where he stands, low and high.
const LOW = { x: -140, y: 42, floor: 52 }
const HIGH = { x: 165, y: -20, floor: 114 }
const [BAR, TOP, WIDE] = [-205, -355, 545]
const STARTS = [0.25, 1, 1.75]
const FILLS = [0.12, 0.28, 0.42, 0.56]

/** Out of a message, into a hand, and up to the bar. */
const coin = (i: number) => (t: number): Partial<Place> => {
  const s = STARTS[i]
  const hand = i % 2 ? { x: LOW.x + 205, y: 20 } : { x: LOW.x - 215, y: 20 }
  const fall = span(t, s + 0.1, s + 0.5, 'in')
  const throwing = span(t, s + 0.65, s + 1.05)
  const end = BAR + WIDE * FILLS[i] + 20
  return {
    x: mix(mix(-400 + i * 8, hand.x, span(t, s + 0.1, s + 0.5, 'lin')), end, throwing),
    y: mix(mix(-170, hand.y, fall), TOP, throwing) - Math.sin(throwing * Math.PI) * 40 - Math.sin(span(t, s + 0.1, s + 0.5, 'lin') * Math.PI) * 60,
    r: t * 200, s: span(t, s, s + 0.15, 'back') * (1 - span(t, s + 0.98, s + 1.1)),
  }
}
const message = (i: number): Key<Place>[] => [[0, { s: 0 }], [STARTS[i] - 0.2, { s: 0, y: 14 }], [STARTS[i], { s: 1, y: 0 }, 'back'], [STARTS[i] + 0.5, { s: 1, y: 0 }], [STARTS[i] + 0.58, { s: 0, y: -18 }, 'in']]
const edge = (full: number) => BAR + WIDE * full

export const levels: Act = {
  title: 'I count XP and levels',
  text: 'Your members earn XP by chatting and in voice. They get rank cards, a leaderboard and roles as a reward.',
  from: 0, to: 8.6, still: 7,
  pose: [
    [0, { ...LOW, size: 0.8, lx: -205, ly: 10, rx: 205, ry: 60, lh: OPEN, rh: OPEN, lookX: -20, lookY: -12, mouth: 150, curve: 46, open: 0, tilt: 0, stern: 0, happy: 0, openL: 1, openR: 1, bigL: 1, bigR: 1 }],
    // Catches the coins and throws them up.
    [0.65, { ly: 0 }], [0.75, { ly: 22 }], [0.95, { ly: -110, lookX: 0, lookY: -20 }, 'out'], [1.3, { ly: 10, ry: 10, lookX: -14 }], [1.5, { ry: 22, lookX: 18, lookY: 0 }], [1.7, { ry: -110, lookY: -20 }, 'out'], [2, { ry: 60, ly: 0 }], [2.25, { ly: 22, lookX: -18, lookY: 0 }], [2.45, { ly: -110, lookY: -20, lookX: 0 }, 'out'],
    // Pushes the rest of the way.
    [2.7, { lh: FIST, rh: FIST, lx: -205, rx: 205, mouth: 150, curve: 46 }],
    [3.05, { lx: edge(0.56) - LOW.x - 95, ly: TOP - LOW.y + 12, rx: edge(0.56) - LOW.x - 25, ry: TOP - LOW.y + 14, tilt: 5, lookX: 16, lookY: -14, mouth: 84, curve: -10, stern: 0.7, openL: 0.65, openR: 0.65 }],
    [4.35, { lx: edge(1) - LOW.x - 95, ly: TOP - LOW.y + 12, rx: edge(1) - LOW.x - 25, ry: TOP - LOW.y + 14, tilt: 11, lookX: 20, mouth: 84, curve: -10, stern: 0.7, openL: 0.65, openR: 0.65, bigL: 1, bigR: 1, open: 0 }, 'in'],
    [4.6, { lh: OPEN, rh: OPEN, stern: 0, openL: 1, openR: 1, bigL: 1.25, bigR: 1.25, mouth: 110, curve: 46, open: 1, tilt: 0, lookX: -16, lookY: -18 }, 'out'],
    [4.9, { lx: -215, ly: -50, rx: 215, ry: -50 }, 'back'], [5.45, { bigL: 1.25, bigR: 1.25, lookX: 0, lookY: -20, tall: 1, wide: 1 }],
    // The crown lands on him, and he hops up.
    [5.58, { tall: 0.88, wide: 1.07 }, 'out'], [5.75, { tall: 1, wide: 1, bigL: 1, bigR: 1, lookY: 0, happy: 0, mouth: 110, open: 1 }], [5.9, { ...LOW, tall: 0.85, wide: 1.08, happy: 1 }], [6.2, { x: 20, y: -170, floor: 80, tall: 1.08, wide: 0.95, tilt: 12 }, 'out'], [6.5, { ...HIGH, tilt: 0, tall: 1.05 }, 'in'], [6.6, { tall: 0.86, wide: 1.08 }, 'out'], [6.8, { tall: 1, wide: 1, mouth: 187, curve: 70, open: 0.7 }],
    [7.7, { ...HIGH, happy: 1, open: 0.7, lx: -215, ly: -50, rx: 215, ry: -50, mouth: 187, curve: 70 }], [7.85, { tall: 0.88, happy: 0 }], [8.1, { x: 0, y: -130, floor: 80, tall: 1.05, tilt: -10 }, 'out'], [8.4, { ...LOW, tall: 1, tilt: 0 }, 'in'], [8.5, { tall: 0.92 }],
    [8.6, { tall: 1, lx: -205, ly: 10, rx: 205, ry: 60, lookX: -20, lookY: -12, mouth: 150, curve: 46, open: 0 }],
  ],
  also(p, t) {
    const pushing = during(t, 3, 4.4)
    p.x += pushing * wave(t, 0.11) * 3
    p.tilt += pushing * wave(t, 0.15) * 1.5
    const cheering = during(t, 6.6, 7.8)
    p.ly += cheering * wave(t, 0.4) * 26
    p.ry -= cheering * wave(t, 0.4) * 26
  },
  props: [
    {
      id: 'podium', layer: 'back',
      art: <g><path d="M-305 198H15V268H-305Z" fill={fill('gold')} {...line} /><path d="M15 136H325V268H15Z" fill={fill('wood')} {...line} /><Label x={-145} y={234} size={42}>2</Label><Label x={170} y={202} size={56} colour={CREAM}>1</Label></g>,
      at: [[0, {}]],
    },
    {
      id: 'bar', layer: 'back',
      art: (
        <g>
          <rect x={BAR} y={TOP - 25} width={WIDE} height={50} rx={25} fill={CREAM} {...line} />
          <svg x={BAR + 6} y={TOP - 19} width={WIDE - 12} height={38}><g data-part="fill"><rect x={-WIDE} width={WIDE} height={38} rx={19} fill={fill('gold')} /><rect x={-WIDE} y={6} width={WIDE - 16} height={7} rx={3.5} fill={CREAM} opacity={0.6} /></g></svg>
          <rect x={BAR} y={TOP - 25} width={WIDE} height={50} rx={25} fill="none" {...line} />
        </g>
      ),
      at: [[0, {}]],
      parts: { fill: [[0, { x: WIDE * FILLS[0] }], ...STARTS.flatMap((s, i): Key<Place>[] => [[s + 1.02, { x: WIDE * FILLS[i] }], [s + 1.2, { x: WIDE * FILLS[i + 1] }, 'back']]), [3.05, { x: WIDE * 0.56 }], [4.35, { x: WIDE }, 'in'], [7.9, { x: WIDE }], [8.5, { x: WIDE * FILLS[0] }]] },
    },
    {
      id: 'badge', layer: 'back',
      art: (
        <g>
          <g data-part="rays">{[...Array(10).keys()].map((i) => <path key={i} d="M0-74V-98" transform={`rotate(${i * 36})`} stroke={GOLD} strokeWidth={9} strokeLinecap="round" />)}</g>
          <path d="M0-64 55-32V32L0 64-55 32V-32Z" fill={fill('dark')} {...line} stroke={GOLD} strokeWidth={7} />
          <Label y={-25} size={14} colour={GOLD}>LEVEL</Label>
          <g data-part="old"><Label y={9} size={46} colour={CREAM}>17</Label></g><g data-part="new"><Label y={9} size={46} colour={CREAM}>18</Label></g>
        </g>
      ),
      at: [[0, { x: BAR - 60, y: TOP + 5, s: 1, sx: 1 }], [4.3, { s: 1, sx: 1 }], [4.45, { sx: 0 }, 'in'], [4.65, { sx: 1, s: 1.25 }, 'back'], [5.1, { s: 1 }], [7.2, { sx: 1 }], [7.4, { sx: -1 }], [7.6, { sx: 1 }], [8.2, { sx: 1 }], [8.35, { sx: 0 }], [8.5, { sx: 1 }]],
      parts: {
        old: [[0, { o: 1 }], [4.45, { o: 0 }, 'hold'], [8.35, { o: 1 }, 'hold']], new: [[0, { o: 0 }], [4.45, { o: 1 }, 'hold'], [8.35, { o: 0 }, 'hold']],
        rays: [[0, { s: 0.5, o: 0 }], [4.45, { s: 0.5, o: 0 }], [4.55, { o: 1 }], [4.95, { s: 1.3, o: 1 }, 'out'], [5.2, { o: 0 }], [7.2, { s: 0.5, o: 0 }, 'hold'], [7.3, { o: 1 }], [7.6, { s: 1.15, o: 1 }, 'out'], [7.8, { o: 0 }]],
      },
    },
    {
      id: 'chat', layer: 'back',
      art: <g>{['hi all!', 'nice one', 'gg'].map((text, i) => <g key={text} data-part={`m${i}`}><path d="M-64-28H64A16 16 0 0 1 80-12V12A16 16 0 0 1 64 28H-38L-62 48-58 28H-64A16 16 0 0 1-80 12V-12A16 16 0 0 1-64-28Z" fill={fill('sand')} {...line} strokeWidth={4} /><Label size={24}>{text}</Label></g>)}</g>,
      at: [[0, { x: -405, y: -195 }]],
      parts: { m0: message(0), m1: message(1), m2: message(2) },
    },
    ...STARTS.map((_, i) => ({ id: `coin${i}`, layer: 'top' as const, art: <Coin />, at: coin(i) })),
    {
      id: 'crown', layer: 'front', art: <Crown />,
      at: (t, p) => {
        const fall = 1 - span(t, 5, 5.5, 'in')
        const off = span(t, 7.75, 8.15, 'in')
        const a = (p.tilt * Math.PI) / 180
        const up = 152 * p.tall + 22
        return { x: p.x + Math.sin(a) * up, y: p.y - Math.cos(a) * up - fall * 420 - off * 420, r: p.tilt + fall * 50 + off * 60, o: during(t, 4.95, 8.2, 0.1) }
      },
    },
  ],
  visitors: [
    { name: 'Maple', colour: COLOURS.Maple, clicks: STARTS.map((s) => s - 0.1), keys: [[0, { x: -370, y: -185, o: 1 }], [2.3, { x: -360, y: -180, o: 1 }], [2.9, { x: -480, y: -40 }], [3, { o: 0 }], [7.7, { x: -480, y: -40, o: 0 }], [7.9, { o: 1 }], [8.5, { x: -370, y: -185 }]] },
    { name: 'Otto', colour: COLOURS.Otto, clicks: [7.2], keys: [[6.2, { x: -440, y: -120, o: 0 }], [6.4, { o: 1 }], [7.1, { x: BAR - 50, y: TOP + 20 }], [7.5, { x: BAR - 50, y: TOP + 20, o: 1 }], [7.8, { x: BAR - 120, y: TOP + 120 }], [7.9, { o: 0 }]] },
  ],
}
