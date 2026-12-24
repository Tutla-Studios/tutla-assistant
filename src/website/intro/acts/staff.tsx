import { COLOURS, during, FIST, left, mix, OPEN, span, THUMB, wave, type Act, type Key, type Place, type Pose } from '@/website/intro/motion'
import { CREAM, fill, GOLD, INK, Label, line, Stamped, WOOD } from '@/website/intro/paint'

// The ladder, on the right, and its rungs from the bottom up.
const LADDER = { x: 330, y: 0 }
const RUNGS = [175, 45, -85, -215]
const RANKS = ['Trial', 'Helper', 'Mod', 'Admin']
// When a point is ticked off, and when the staff member climbs a rung after it.
const TICKS = [0.9, 2.5, 4.1]
const CLIMBS = TICKS.map((t) => t + 0.85)

/** The clipboard with what a staff member did this week. */
export const Clipboard = () => (
  <g>
    <rect x={-58} y={-74} width={116} height={148} rx={12} fill={fill('wood')} {...line} />
    <rect x={-46} y={-58} width={92} height={120} rx={6} fill={CREAM} {...line} strokeWidth={4} />
    <rect x={-22} y={-84} width={44} height={22} rx={6} fill={fill('gold')} {...line} strokeWidth={4} />
    {[-28, 6, 40].map((y, i) => (
      <g key={y}>
        <rect x={-34} y={y - 11} width={20} height={20} rx={4} fill="none" stroke={INK} strokeWidth={4} />
        <path d={`M-4 ${y}H34`} stroke={WOOD} strokeWidth={6} strokeLinecap="round" />
        <path data-part={`tick${i}`} d={`M-31 ${y - 1}-24 ${y + 6}-10 ${y - 12}`} pathLength={1} strokeDasharray={1} fill="none" stroke={GOLD} strokeWidth={7} strokeLinecap="round" strokeLinejoin="round" />
      </g>
    ))}
  </g>
)

/** A staff member, as a badge with a head and shoulders. */
const Member = () => (
  <g>
    <circle r={40} fill={fill('gold')} {...line} />
    <circle cy={-10} r={13} fill={CREAM} {...line} strokeWidth={4} />
    <path d="M-22 26C-20 8 20 8 22 26" fill={CREAM} {...line} strokeWidth={4} />
  </g>
)

/** Up a rung, with a little hop. */
const climbing = (t: number): Partial<Place> => {
  let y = RUNGS[0] - 50
  let hop = 0
  for (const [i, at] of CLIMBS.entries()) {
    const up = span(t, at, at + 0.45, 'back')
    y = mix(y, RUNGS[i + 1] - 50, up)
    hop += Math.sin(span(t, at, at + 0.45, 'lin') * Math.PI) * 30
  }
  // Back down to the start at the end, for the next time.
  const reset = span(t, 8.1, 8.5)
  return { x: LADDER.x, y: mix(y, RUNGS[0] - 50, reset) - hop, r: hop * 0.3, o: 1 - during(t, 8.1, 8.5, 0.15) }
}

/** "+10", from the clipboard to the staff member. */
const point = (i: number) => (t: number, p: Pose): Partial<Place> => {
  const s = TICKS[i] + 0.2
  const fly = span(t, s, s + 0.6, 'in')
  const from = left(p, 40, -60)
  return { x: mix(from.x, LADDER.x, fly), y: mix(from.y, RUNGS[i] - 70, fly) - Math.sin(fly * Math.PI) * 120, s: span(t, s, s + 0.15, 'back'), o: during(t, s, s + 0.65, 0.08) }
}

const tick = (i: number): Key<Place>[] => [[0, { draw: 0 }], [TICKS[i], { draw: 0 }], [TICKS[i] + 0.3, { draw: 1 }, 'out'], [8.1, { draw: 1 }], [8.3, { draw: 0 }]]

export const staff: Act = {
  title: 'I run your staff team.',
  text: 'Your staff earn points for the work they do, climb the ladder you design, and see what they need for the next rank.',
  from: 0, to: 8.6, still: 6.4,
  pose: [
    [0, { x: -150, y: 0, lx: -230, ly: 40, rx: 230, ry: 110, lh: FIST, rh: OPEN, lr: 0, rr: 0, lookX: -18, lookY: 6, tilt: -3, stern: 0, happy: 0, mouth: 150, curve: 40, open: 0, mouthX: 0, openL: 1, openR: 1 }],
    // Ticks off a point, and watches it fly to the ladder. Three times.
    ...TICKS.flatMap((s): Key<Pose>[] => [
      [s - 0.15, { rx: 140, ry: 0, rr: -30, lookX: -18, lookY: 6, tilt: -3 }, 'out'],
      [s + 0.25, { rx: 120, ry: 20, rr: -40 }, 'out'],
      [s + 0.45, { rx: 230, ry: 110, rr: 0, lookX: 24, lookY: -14, tilt: 4 }],
      [s + 1.2, { lookX: 24, lookY: -18, tilt: 4 }],
    ]),
    // Reaches the top: thumbs up, with a big grin.
    [5.6, { lookX: 24, lookY: -22, mouth: 150, curve: 40, open: 0, happy: 0 }],
    [5.85, { rh: THUMB, rx: 210, ry: -60, rr: -10, mouth: 187, curve: 74, open: 0.7, happy: 1, tilt: 6 }, 'back'],
    [7.6, { rh: THUMB, rx: 210, ry: -60, rr: -10, mouth: 187, curve: 74, open: 0.7, happy: 1, tilt: 6 }],
    [8.1, { rh: OPEN, rx: 230, ry: 110, rr: 0, mouth: 150, curve: 40, open: 0, happy: 0, tilt: -3, lookX: -18, lookY: 6 }],
    [8.6, { x: -150, lx: -230, ly: 40 }],
  ],
  also(p, t) {
    const cheering = during(t, 5.9, 7.6)
    p.y -= cheering * Math.abs(wave(t, 0.5)) * 18
    p.ly += wave(t, 2.2) * 6
  },
  props: [
    {
      id: 'ladder', layer: 'back',
      art: (
        <g>
          {[-70, 70].map((x) => <path key={x} d={`M${x} 235V-290`} stroke={INK} strokeWidth={22} strokeLinecap="round" />)}
          {[-70, 70].map((x) => <path key={x} d={`M${x} 235V-290`} stroke={WOOD} strokeWidth={12} strokeLinecap="round" />)}
          {RUNGS.map((y, i) => (
            <g key={y}>
              <rect x={-70} y={y - 9} width={140} height={18} rx={8} fill={fill('gold')} {...line} strokeWidth={4} />
              <g transform={`translate(-150 ${y})`}><rect x={-52} y={-19} width={104} height={38} rx={10} fill={fill(i === 3 ? 'dark' : 'sand')} {...line} strokeWidth={4} /><Label size={20} colour={i === 3 ? CREAM : INK}>{RANKS[i]}</Label></g>
            </g>
          ))}
        </g>
      ),
      at: [[0, LADDER]],
    },
    {
      id: 'clipboard', layer: 'top', art: <Clipboard />,
      at: (t, p) => ({ ...left(p, 20, -50), r: -8 + wave(t, 2.2) * 2 }),
      parts: { tick0: tick(0), tick1: tick(1), tick2: tick(2) },
    },
    { id: 'member', layer: 'front', art: <Member />, at: climbing },
    ...TICKS.map((_, i) => ({ id: `point${i}`, layer: 'top' as const, art: <g><circle r={30} fill={fill('gold')} {...line} /><Label size={22}>+10</Label></g>, at: point(i) })),
    {
      id: 'promoted', layer: 'top', art: <Stamped width={200}>PROMOTED</Stamped>,
      at: [[0, { x: LADDER.x - 20, y: -340, s: 0, o: 0 }], [5.75, { s: 0, o: 0 }], [5.95, { s: 1.15, o: 1 }, 'back'], [6.15, { s: 1 }], [7.9, { s: 1, o: 1 }], [8.15, { s: 0.6, o: 0 }]],
      extra: true,
    },
  ],
  visitors: [
    { name: 'Juno', colour: COLOURS.Juno, clicks: [5.7], keys: [[4.9, { x: 500, y: -380, o: 0 }], [5.1, { o: 1 }], [5.6, { x: LADDER.x + 40, y: -330 }], [6.2, { x: LADDER.x + 40, y: -330, o: 1 }], [6.8, { x: 520, y: -200 }], [6.9, { o: 0 }]] },
  ],
}
