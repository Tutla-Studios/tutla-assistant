import { COLOURS, FIST, left, mix, OPEN, right, span, wave, type Act, type Motion, type Pose } from '@/website/intro/motion'
import { BROWN, CREAM, fill, INK, Label, line, Stamp, Stamped, TAN, WOOD } from '@/website/intro/paint'

export const Ticket = ({ label, name }: { label: string; name?: string }) => (
  <g>
    <path d="M-78-38H78V-14A14 14 0 0 0 78 14V38H-78V14A14 14 0 0 0-78-14Z" fill={fill('gold')} {...line} />
    <path d="M44-30V30" stroke={INK} strokeWidth={3} strokeDasharray="5 6" />
    <Label x={-17} size={label.length > 7 ? 18 : 23}>{label}</Label>
    <circle cx={61} r={5} fill={INK} />
    {name && <g data-part="name"><rect x={-40} y={-62} width={80} height={32} rx={9} fill={BROWN} {...line} strokeWidth={4} /><Label y={-46} size={18} colour={CREAM}>{name}</Label></g>}
  </g>
)

const ROLL = { x: -385, y: 180 }
/** Three tickets in the air, each a third of a round behind the other. */
function juggled(t: number, ticket: number) {
  const round = (((t / 1.5 + ticket / 3) % 1) + 1) % 1
  const back = round >= 0.5
  const x = (round % 0.5) / 0.36
  const side = back ? -1 : 1
  // It only spins in throws that are whole, not while the juggling begins or ends.
  const thrown = t - x * 0.54
  const spins = thrown > 1.7 && thrown < 3.9
  if (x < 1) return { x: mix(-225, 225, x) * side, y: 45 - 4 * 335 * x * (1 - x), r: spins ? side * 360 * x : 0 }
  const held = (x - 1) / (0.5 / 0.36 - 1)
  return { x: side * (225 + Math.sin(held * Math.PI) * 24), y: 45 + Math.sin(held * Math.PI) * 26, r: 0 }
}

/** From the roll, through the air, to wherever `after` says. */
const ticket = (i: number, after: (t: number, pose: Pose) => { x: number; y: number; r: number }): Motion => (t, pose) => {
  const start = 0.2 + i * 0.4
  const out = span(t, start, start + 0.35, 'back')
  const hand = left(pose, 10 + i * 12, -34)
  const before = { x: mix(ROLL.x + 40, hand.x, out), y: mix(ROLL.y, hand.y, out), r: -20 + i * 12 }
  const flying = juggled(t, i)
  const up = span(t, 1.35, 1.75)
  const end = after(t, pose)
  const down = span(t, 4.45, 4.85)
  const to = (a: number, b: number, c: number) => mix(mix(a, b, up), c, down)
  const gone = i ? span(t, 7.1 + i * 0.15, 7.45 + i * 0.15, 'in') : 0
  return {
    x: mix(to(before.x, flying.x, end.x), ROLL.x + 40, gone), y: mix(to(before.y, flying.y, end.y), ROLL.y, gone),
    r: to(before.r, flying.r, end.r), s: mix(0.25, 1, out) * (1 - gone * 0.75), o: t < start || gone === 1 ? 0 : i ? 1 : 1 - span(t, 7.4, 7.6),
  }
}

const claimed = juggled(3.25, 1)

export const tickets: Act = {
  title: 'I keep your tickets in order',
  text: 'Members press a button and get a private place to talk to your staff. You can claim , close , and keep the transcript.',
  from: 0, to: 8, still: 3.1,
  pose: [
    [0, { lx: -330, ly: 150, lr: -30, lookX: -18, lookY: 8, curve: 50, mouth: 187, open: 0, rx: 250, ry: 100, rr: 0, lh: FIST, rh: OPEN, tilt: -3, stern: 0, happy: 0 }],
    // Pulls three off the roll.
    [0.35, { lx: -285, ly: 70 }, 'back'], [0.6, { lx: -330, ly: 150 }], [0.75, { lx: -280, ly: 60 }, 'back'], [1, { lx: -330, ly: 150 }], [1.2, { lx: -270, ly: 60, mouth: 187, lr: -30 }, 'back'],
    // Juggles them.
    [1.5, { lx: -225, ly: 85, lr: 0, rx: 225, ry: 85, lh: OPEN, lookY: -15, lookX: 0, mouth: 36, curve: 6, open: 0.5, tilt: 0 }],
    [4.4, { lx: -225, ly: 85, rx: 225, ry: 85, lookY: -15, mouth: 36, curve: 6, open: 0.5 }],
    // One lands on his head.
    [4.8, { tall: 1, wide: 1, lh: FIST }], [4.92, { tall: 0.9, wide: 1.06, lookY: -20, mouth: 120, curve: 60, open: 0.6 }, 'out'], [5.15, { tall: 1, wide: 1, lx: -250, ly: 90 }],
    [5.4, { mouth: 120, curve: 40, open: 0, lookY: -20, rx: 250, ry: 40, rh: FIST, stern: 0 }],
    // Closed!
    [5.75, { rx: 70, ry: 60, lookY: 14, stern: 0.55, tilt: 3 }], [5.98, { rx: 40, ry: 148, tall: 1 }, 'in'], [6.05, { tall: 0.94 }], [6.25, { rx: 40, ry: 148, tall: 1, stern: 0.55 }],
    [6.6, { rx: 230, ry: 60, stern: 0, lookY: 0, lookX: 16, mouth: 187, curve: 74, happy: 0, tilt: 3 }], [6.85, { rh: OPEN, happy: 1 }], [7, { rx: 130, ry: 150 }], [7.25, { rx: 285, ry: -60, rr: 30, tilt: 6 }, 'out'],
    [7.4, { happy: 1, lx: -250, ly: 90 }], [7.65, { happy: 0, lh: FIST }],
    [8, { lx: -330, ly: 150, lr: -30, lookX: -18, lookY: 8, curve: 50, rx: 250, ry: 100, rr: 0, tilt: -3, mouth: 187, open: 0 }],
  ],
  also(p, t) {
    const juggling = span(t, 1.4, 1.8) * (1 - span(t, 4.3, 4.6))
    p.ly += juggling * wave(t, 0.5) * 20
    p.ry += juggling * wave(t, 0.5, 0.5) * 20
    p.lookX += juggling * wave(t, 0.75) * 17
    p.tilt += juggling * wave(t, 1.5) * 4
  },
  props: [
    {
      id: 'roll', layer: 'back',
      art: (
        <g>
          <path d="M0-58H74V58Z" fill={TAN} {...line} />
          <g data-part="wheel"><circle r={64} fill={fill('gold')} {...line} /><circle r={44} fill="none" stroke={WOOD} strokeWidth={4} strokeDasharray="30 12" /><circle r={21} fill={fill('dark')} {...line} /></g>
        </g>
      ),
      at: [[0, ROLL]],
      parts: { wheel: [[0.2, { r: 0 }], [0.5, { r: 100 }, 'out'], [0.6, { r: 100 }], [0.9, { r: 200 }, 'out'], [1, { r: 200 }], [1.4, { r: 320 }, 'out'], [7.1, { r: 320 }], [7.7, { r: 0 }]] },
    },
    {
      id: 'sign', layer: 'back', extra: true,
      art: (
        <g>
          <path d="M-62 46 0-6 62 46" fill="none" {...line} /><circle cy={-8} r={8} fill={WOOD} {...line} strokeWidth={4} />
          {[['open', 'Open', 'sand', INK], ['shut', 'Closed', 'dark', CREAM]].map(([part, word, paint, colour]) => (
            <g key={part} data-part={part}><rect x={-88} y={44} width={176} height={72} rx={14} fill={fill(paint as 'sand')} {...line} /><Label y={81} size={32} colour={colour}>{word}</Label></g>
          ))}
        </g>
      ),
      at: (t) => ({ x: 355, y: -400, r: wave(t, 2) * 5 + Math.max(0, 1 - Math.abs(t - 6.9) * 2) * 12 }),
      parts: {
        open: [[0, { sx: 1 }], [6.55, { sx: 1 }], [6.7, { sx: 0 }, 'in'], [7.8, { sx: 0 }], [8, { sx: 1 }, 'out']],
        shut: [[0, { sx: 0 }], [6.7, { sx: 0 }], [6.9, { sx: 1 }, 'back'], [7.65, { sx: 1 }], [7.8, { sx: 0 }, 'in']],
      },
    },
    { id: 'c', layer: 'front', art: <Ticket label="Partner" />, at: ticket(2, (_t, p) => ({ ...left(p, 0, -44), r: -24 })) },
    { id: 'b', layer: 'front', art: <Ticket label="Report" name="Juno" />, at: ticket(1, (_t, p) => ({ ...left(p, 14, -30), r: 6 })), parts: { name: [[0, { s: 0 }], [3.25, { s: 0 }], [3.5, { s: 1 }, 'back'], [7.7, { s: 0 }, 'hold']] } },
    {
      id: 'a', layer: 'front',
      art: <g><Ticket label="Support" /><g data-part="closed"><Stamped width={118}>Closed</Stamped></g></g>,
      // On his head, down to the table, stamped, and away.
      at: ticket(0, (t, p) => {
        const down = span(t, 5.35, 5.75)
        const off = span(t, 7.05, 7.6, 'in')
        return { x: mix(mix(p.x, 40, down), 620, off), y: mix(mix(p.y - 190 * p.tall - 36, 232, down), -330, off) - Math.sin(down * Math.PI) * 60, r: mix(p.tilt, 0, down) + off * 300 }
      }),
      parts: { closed: [[0, { o: 0, s: 1.5 }], [5.97, { o: 0, s: 1.5 }], [6.05, { o: 1, s: 1 }]] },
    },
    { id: 'stamp', layer: 'front', art: <Stamp />, at: (t, p) => ({ ...right(p), r: p.rr, s: span(t, 5.2, 5.45, 'back') * (1 - span(t, 6.6, 6.8)) }) },
  ],
  visitors: [
    { name: 'Maple', colour: COLOURS.Maple, clicks: [0.2, 0.6, 1], keys: [[0, { x: -375, y: 195, o: 1 }], [1.3, { x: -375, y: 195 }], [2, { x: -470, y: 60, o: 1 }], [2.2, { o: 0 }], [7, { x: -470, y: 60, o: 0 }], [7.2, { o: 1 }], [7.8, { x: -375, y: 195 }]] },
    { name: 'Juno', colour: COLOURS.Juno, clicks: [3.25], keys: [[2, { x: 470, y: -180, o: 0 }], [2.3, { o: 1 }], [3.2, { x: claimed.x + 12, y: claimed.y + 8 }], [3.6, { x: claimed.x + 40, y: claimed.y + 10 }], [4.6, { x: 480, y: 10, o: 1 }], [4.8, { o: 0 }]] },
  ],
}
