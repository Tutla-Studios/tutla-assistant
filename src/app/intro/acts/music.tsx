import { COLOURS, during, FIST, mix, OPEN, POINT, span, wave, type Act, type Key, type Motion, type Place } from '../motion'
import { BROWN, CREAM, fill, GOLD, INK, Label, line, SAND, TAN } from '../paint'

export const Record = ({ label = GOLD, part }: { label?: string; part?: string }) => (
  <g data-part={part}><circle r={118} fill={INK} stroke={INK} strokeWidth={5} />{[96, 78, 60].map((r) => <circle key={r} r={r} fill="none" stroke={BROWN} strokeWidth={3} />)}<path d="M0 0 60-96A113 113 0 0 1 96-60ZM0 0-60 96A113 113 0 0 1-96 60Z" fill={CREAM} opacity={0.16} /><circle r={40} fill={label} /><path d="M-22-12H22M-14 14H14" stroke={INK} strokeWidth={5} strokeLinecap="round" /><circle r={6} fill={CREAM} /></g>
)

const DISC = { x: -85, y: 212 }
const dancing = (t: number) => during(t, 3.4, 8.5, 0.3)
const loud = (t: number) => 0.55 + span(t, 5.9, 6.4) * 0.45 - span(t, 8.4, 8.9) * 0.45

const note = (i: number): Motion => (t) => {
  const x = (((t / 2 + i / 4) % 1) + 1) % 1
  const side = i % 2 ? 1 : -1
  return { x: side * (265 + x * 105 + wave(t, 1, i / 4) * 16), y: -90 - x * 270, r: wave(t, 1, i / 4) * 16, s: 0.7 + x * 0.5, o: Math.sin(x * Math.PI) * 1.6 * dancing(t) }
}
const NOTES = [
  <path key="0" d="M-18 34V-34L26-44V22" fill="none" stroke={INK} strokeWidth={9} strokeLinejoin="round" />, <path key="1" d="M0 34V-40Q8-18 26-14" fill="none" stroke={INK} strokeWidth={9} strokeLinecap="round" strokeLinejoin="round" />,
]

const ready = { lx: -235, ly: -150, rx: 250, ry: 90, lh: FIST, rh: OPEN }

export const music: Act = {
  title: 'I play your music.',
  text: 'Songs, albums and playlists in your voice channel, with a queue, loop and shuffle. This one needs Tutla Premium.',
  from: 1, to: 9, still: 5.8,
  pose: [
    // Headphones on.
    [0, { y: -28, lx: -240, ly: -20, rx: 240, ry: -20, lh: OPEN, rh: OPEN, lookX: 0, lookY: -20, mouth: 100, curve: 30, open: 0, tall: 1, happy: 0, tilt: 0 }],
    [0.55, { lookY: -20, tall: 1 }], [0.66, { tall: 0.88 }], [0.85, { tall: 1, lookY: 0, mouth: 160, curve: 56 }],
    [1, { ...ready, lookX: -16, lookY: -10 }],
    // The record goes on, and back and forth.
    [1.7, { lx: -190, ly: 165, lookX: -14, lookY: 14, tilt: -3 }], [2, { lh: POINT, lr: 0 }], [2.15, { lx: -130, ly: 215, lr: 150, mouth: 48, curve: 4, open: 0.55 }],
    [2.4, { lx: -175 }], [2.6, { lx: -110 }, 'out'], [2.8, { lx: -175 }], [3, { lx: -110 }, 'out'], [3.2, { lx: -175, ly: 215, lr: 150, mouth: 48, curve: 4, open: 0.55, tilt: -3, happy: 0, lookX: -14, lookY: 14 }],
    // And now the beat.
    [3.6, { lh: OPEN, lx: -262, ly: -20, lr: -10, rx: 262, ry: -20, rr: 10, mouth: 187, curve: 70, open: 0.35, happy: 1, tilt: 0, lookX: 0, lookY: 0 }],
    [6.85, { tilt: 0 }], [7.6, { tilt: 360 }], [7.601, { tilt: 0 }, 'hold'],
    [8.3, { lx: -262, ly: -20, lr: -10, rx: 262, ry: -20, rr: 10, happy: 1, open: 0.35, mouth: 187, curve: 70 }], [8.6, { lh: FIST, happy: 0 }], [9, { ...ready, lr: 0, rr: 0, lookX: -16, lookY: -10, mouth: 160, curve: 56, open: 0 }],
  ],
  also(p, t) {
    const beat = dancing(t)
    const down = Math.abs(wave(t, 1))
    p.y += beat * (down * 20 - 10)
    p.tall -= beat * down * 0.05
    p.wide += beat * down * 0.04
    p.tilt += beat * wave(t, 2) * 5
    p.ly += beat * wave(t, 1) * 34
    p.ry -= beat * wave(t, 1) * 34
  },
  props: [
    ...[-430, -375, 375, 430].map((x, i) => ({
      id: `bar${i}`, layer: 'back' as const, extra: i === 0 || i === 3, art: <g><rect x={-21} y={-260} width={42} height={260} rx={10} fill={fill(i % 2 ? 'wood' : 'gold')} {...line} /></g>,
      at: (t: number): Partial<Place> => ({ x, y: 250, sy: mix(0.14, 0.3 + Math.abs(wave(t, [1, 0.8, 0.5, 1.6][i], i * 0.17)) * 0.7, dancing(t) * loud(t)) }),
    })),
    ...[0, 1, 2, 3].map((i) => ({ id: `note${i}`, layer: 'back' as const, extra: i > 1, art: <g>{NOTES[i % 2]}<ellipse cx={i % 2 ? -11 : -29} cy={35} rx={14} ry={11} fill={INK} />{i % 2 === 0 && <ellipse cx={15} cy={23} rx={14} ry={11} fill={INK} />}</g>, at: note(i) })),
    {
      id: 'headphones', layer: 'front',
      art: <g><path d="M-204-30V-146A72 72 0 0 1-132-218H132A72 72 0 0 1 204-146V-30" fill="none" stroke={INK} strokeWidth={36} /><path d="M-204-30V-146A72 72 0 0 1-132-218H132A72 72 0 0 1 204-146V-30" fill="none" stroke={TAN} strokeWidth={24} />{[-1, 1].map((s) => <g key={s} transform={`scale(${s} 1)`}><rect x={174} y={-74} width={58} height={126} rx={26} fill={fill('wood')} {...line} /><rect x={164} y={-58} width={24} height={94} rx={11} fill={fill('dark')} /></g>)}</g>,
      at: (t, p) => ({ x: p.x, y: p.y - (1 - span(t, 0.15, 0.6, 'in')) * 560, r: p.tilt, sx: p.wide, sy: p.tall, o: span(t, 0.1, 0.2) }),
    },
    {
      id: 'deck', layer: 'front',
      art: (
        <g>
          <path d="M-250 196H250L275 236V296A14 14 0 0 1 261 310H-261A14 14 0 0 1-275 296V236Z" fill={fill('wood')} {...line} /><path d="M-273 238H273" {...line} strokeWidth={4} />
          <ellipse cx={DISC.x} cy={DISC.y + 4} rx={132} ry={23} fill={INK} opacity={0.4} />
          {/* Lies flat on the deck, and turns to us when he holds it. */}
          <g data-part="record"><g data-part="spin"><Record part="one" /><Record part="two" label={SAND} /></g></g>
          <g data-part="arm"><path d="M0 0-58 16" stroke={INK} strokeWidth={15} strokeLinecap="round" /><path d="M0 0-58 16" stroke={SAND} strokeWidth={7} strokeLinecap="round" /><circle r={15} fill={GOLD} {...line} strokeWidth={4} /></g>
          <g data-part="skip"><rect x={-44} y={-19} width={88} height={38} rx={10} fill={fill('sand')} {...line} strokeWidth={4} /><Label size={20}>Skip</Label></g>
          <g data-part="knob"><circle r={24} fill={fill('dark')} {...line} stroke={GOLD} strokeWidth={4} /><path d="M0-4V-17" stroke={CREAM} strokeWidth={6} strokeLinecap="round" /></g>
          {[-210, -180, -150, -120].map((x) => <circle key={x} cx={x} cy={274} r={7} fill={TAN} stroke={INK} strokeWidth={3} />)}
        </g>
      ),
      at: [[0, {}]],
      parts: {
        record: [[0, { x: -320, y: -200, sy: 1, s: 0.9, o: 0 }], [0.75, { o: 0 }], [1, { x: -320, y: -200, sy: 1, s: 0.9, o: 1 }], [1.75, { x: DISC.x, y: DISC.y, sy: 0.18, s: 1 }], [4.7, { x: DISC.x, y: DISC.y, sy: 0.18, o: 1 }], [4.88, { o: 1 }], [5, { x: 320, y: -420, sy: 1, o: 0 }, 'in'], [5.02, { x: DISC.x, y: -420, sy: 0.6 }, 'hold'], [5.1, { o: 1 }], [5.4, { y: DISC.y, sy: 0.18 }, 'bounce'], [8.3, { x: DISC.x, y: DISC.y, sy: 0.18, o: 1 }], [8.5, { o: 1 }], [8.65, { x: 420, y: -500, sy: 1, o: 0 }, 'in'], [8.7, { x: -420, y: -420, o: 0 }, 'hold'], [8.75, { o: 1 }], [9, { x: -320, y: -200, sy: 1, s: 0.9 }, 'out']] as Key<Place>[],
        spin: [[0, { r: 0 }], [2.2, { r: 0 }], [2.4, { r: -50 }], [2.6, { r: 40 }, 'out'], [2.8, { r: -50 }], [3, { r: 40 }, 'out'], [3.2, { r: -50 }], [8.4, { r: 2000 }, 'lin'], [8.7, { r: 0 }, 'hold']],
        one: [[0, { o: 1 }], [5.01, { o: 0 }, 'hold'], [8.7, { o: 1 }, 'hold']], two: [[0, { o: 0 }], [5.01, { o: 1 }, 'hold'], [8.7, { o: 0 }, 'hold']],
        arm: [[0, { x: 110, y: 204, r: 26 }], [3.2, { r: 26 }], [3.4, { r: 0 }], [4.6, { r: 0 }], [4.75, { r: 26 }], [5.4, { r: 26 }], [5.55, { r: 0 }], [8.1, { r: 0 }], [8.3, { r: 26 }]],
        skip: [[0, { x: 70, y: 273, s: 1 }], [4.58, { s: 1 }], [4.66, { s: 0.86 }], [4.85, { s: 1 }, 'back']],
        knob: [[0, { x: 195, y: 273, r: -60 }], [5.9, { r: -60 }], [6.4, { r: 80 }], [8.4, { r: 80 }], [8.9, { r: -60 }]],
      },
    },
  ],
  visitors: [
    { name: 'Kit', colour: COLOURS.Kit, clicks: [4.58], keys: [[3.5, { x: 470, y: 100, o: 0 }], [3.7, { o: 1 }], [4.45, { x: 80, y: 280 }], [4.8, { x: 80, y: 280, o: 1 }], [5.4, { x: -20, y: 345 }], [5.5, { o: 0 }]] },
    { name: 'Maple', colour: COLOURS.Maple, clicks: [5.85], keys: [[4.9, { x: 480, y: 140, o: 0 }], [5.1, { o: 1 }], [5.8, { x: 205, y: 280 }], [6.4, { x: 225, y: 270 }], [6.6, { x: 225, y: 270, o: 1 }], [7.2, { x: 480, y: 160 }], [7.3, { o: 0 }]] },
  ],
}
