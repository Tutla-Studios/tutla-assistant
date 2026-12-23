import { COLOURS, FIST, OPEN, right, span, THUMB, wave, type Act, type Key, type Place, type Pose } from '@/website/intro/motion'
import { BROWN, Button, CREAM, fill, GOLD, INK, Label, line, Stamp, Stamped, TAN } from '@/website/intro/paint'

const BODY = 80
const SHEET = { x: -285, y: 35 }
const ROWS = [-62, -8, 46]
const STARTS = [0.3, 1.05, 1.8]

export const Badge = () => (
  <g>
    <rect x={-84} y={-25} width={168} height={50} rx={25} fill={fill('dark')} {...line} />
    <circle cx={-56} r={10} fill={TAN} />
    <Label x={14} size={21} colour={CREAM}>Moderator</Label>
  </g>
)

const Pencil = () => (
  <g transform="rotate(45)">
    <path d="M-10-70H10V38L0 64L-10 38Z" fill={fill('gold')} {...line} strokeWidth={4} />
    <path d="M-5 52 0 64 5 52Z" fill={INK} /><path d="M-10-70H10V-50H-10Z" fill={BROWN} {...line} strokeWidth={4} />
  </g>
)

/** Where his right hand is when the tip of the pencil is at this place on the sheet. */
const write = (x: number, y: number) => ({ rx: SHEET.x + x + 45 - BODY, ry: SHEET.y + y - 45 })
const writing: Key<Pose>[] = ROWS.flatMap((row, i): Key<Pose>[] => [[STARTS[i], write(-66, row)], [STARTS[i] + 0.55, write(66, row), 'lin']])
const appears = (at: number): Key<Place>[] => [[0, { s: 0 }], [at, { s: 0 }], [at + 0.2, { s: 1 }, 'back'], [8.45, { s: 0 }, 'hold']]
const holding = { x: BODY, lx: SHEET.x - 108 - BODY, ly: SHEET.y + 90, lr: 20, lh: FIST }

export const applications: Act = {
  title: 'I collect applications',
  text: 'Ask your questions in a pop-up or in DMs. Accept someone, and they get the role and a message from me. Useful for making staff applications.',
  from: 0, to: 8.6, still: 7.5,
  pose: [
    [0, { ...holding, ...write(-66, ROWS[0] - 20), rh: FIST, rr: 0, lookX: -20, lookY: 12, mouth: 70, curve: 12, mouthX: -20, open: 0, openL: 0.8, openR: 0.8, bigR: 1, tilt: -4, happy: 0 }],
    ...writing,
    // Reads it through the glass, and then looks at you through it.
    [2.65, { rx: 230, ry: 90, lookX: -20, lookY: 12, openL: 0.8, openR: 0.8 }], [3.1, { rx: SHEET.x + 28 - BODY, ry: SHEET.y + 10, openL: 0.4, openR: 0.7, tilt: -7 }], [3.5, { rx: SHEET.x + 45 - BODY, ry: SHEET.y + 80, lookX: -22, lookY: 14, bigR: 1 }],
    [3.9, { rx: 95, ry: 2, lookX: 0, lookY: 0, bigR: 1.75, openR: 1, openL: 0.45, tilt: 3 }, 'back'], [4.5, { rx: 95, ry: 2, bigR: 1.75, openL: 0.45, mouth: 70, curve: 12 }],
    // Hmm.
    [4.8, { rx: 60, ry: 178, bigR: 1, openL: 1, openR: 1, lookX: 14, lookY: -16, mouth: 48, curve: -6, mouthX: 26 }], [5.5, { rx: 60, ry: 178, lookX: 14, lookY: -16, mouth: 48, curve: -6, mouthX: 26, tilt: 5 }],
    // Yes!
    [5.75, { rh: THUMB }], [5.9, { rx: 245, ry: -40, mouth: 187, curve: 72, mouthX: 0, lookX: 0, lookY: 0, tilt: -3, happy: 0 }, 'back'], [6.4, { rx: 245, ry: -40, rh: FIST }],
    [6.75, { rx: SHEET.x - BODY, ry: 10, lookX: -18, lookY: 10 }], [6.95, { rx: SHEET.x - BODY, ry: 68, tall: 1 }, 'in'], [7.02, { tall: 0.95 }], [7.2, { rx: SHEET.x - BODY, ry: 68, tall: 1, lookX: -18 }],
    [7.5, { rx: 235, ry: 50, rh: OPEN, lookX: 0, lookY: 6, curve: 76, happy: 1, tilt: 4 }], [8, { happy: 1, rx: 235, ry: 50, mouth: 187, curve: 76, mouthX: 0 }], [8.25, { rh: FIST, happy: 0 }],
    [8.6, { ...write(-66, ROWS[0] - 20), lookX: -20, lookY: 12, mouth: 70, curve: 12, mouthX: -20, openL: 0.8, openR: 0.8, tilt: -4 }],
  ],
  also(p, t) {
    const scribbling = STARTS.some((s) => t > s && t < s + 0.55) ? 1 : 0
    p.ry += scribbling * wave(t, 0.14) * 5
    if (t > 4.8 && t < 5.5) p.ry -= Math.abs(wave(t, 0.46)) * 12
  },
  props: [
    {
      id: 'board', layer: 'front',
      art: (
        <g>
          <rect x={-118} y={-148} width={236} height={296} rx={16} fill={fill('wood')} {...line} />
          <rect x={-100} y={-122} width={200} height={254} rx={6} fill={CREAM} {...line} strokeWidth={4} />
          <g data-part="sheet">
            <rect x={-100} y={-122} width={200} height={254} rx={6} fill={CREAM} {...line} strokeWidth={4} />
            <rect x={-78} y={-103} width={96} height={13} rx={6} fill={BROWN} />
            {ROWS.map((y, i) => (
              <g key={y}>
                <rect x={-78} y={y - 22} width={58} height={8} rx={4} fill={TAN} />
                <path data-part={`line${i}`} pathLength={1} strokeDasharray={1} d={`M-66 ${y}q8-14 16 0t16 0 16 0 16 0 16 0 16 0 18 0`} fill="none" stroke={INK} strokeWidth={5} strokeLinecap="round" />
                <g transform={`translate(82 ${y - 14})`}><path data-part={`tick${i}`} d="M-9 0-2 7 10-9" fill="none" stroke={GOLD} strokeWidth={7} strokeLinecap="round" strokeLinejoin="round" /></g>
              </g>
            ))}
            <g transform="translate(0 96)"><g data-part="accepted"><Stamped width={150}>Accepted</Stamped></g></g>
          </g>
          <path d="M-42-164H42V-132H-42Z" fill={fill('gold')} {...line} /><circle cy={-164} r={13} fill={CREAM} {...line} />
        </g>
      ),
      at: (t) => ({ ...SHEET, r: -4 + wave(t, 4.3) * 1.2 }),
      parts: {
        sheet: [[0, { x: 0, y: 0, r: 0, o: 1 }], [8, { x: 0, y: 0, r: 0, o: 1 }], [8.4, { x: -120, y: -520, r: -40, o: 0 }, 'in'], [8.5, { x: 0, y: 0, r: 0 }, 'hold'], [8.6, { o: 1 }]],
        ...Object.fromEntries(ROWS.flatMap((_, i) => [
          [`line${i}`, [[0, { draw: 0 }], [STARTS[i], { draw: 0 }], [STARTS[i] + 0.55, { draw: 1 }, 'lin'], [8.45, { draw: 0 }, 'hold']] satisfies Key<Place>[]],
          [`tick${i}`, appears(3 + i * 0.25)],
        ])),
        accepted: [[0, { o: 0, s: 1.6 }], [6.93, { o: 0, s: 1.6 }], [7.02, { o: 1, s: 1 }], [8.45, { o: 0, s: 1.6 }, 'hold']],
      },
    },
    { id: 'button', layer: 'back', art: <Button width={150}>Accept</Button>, at: [[0, { x: -285, y: 235, s: 0 }], [4.7, { s: 0 }], [4.95, { s: 1 }, 'back'], [5.55, { s: 1 }], [5.62, { s: 0.88 }], [5.75, { s: 1 }], [6.2, { s: 1 }], [6.4, { s: 0 }, 'in']] },
    { id: 'pencil', layer: 'front', art: <Pencil />, at: (t, p) => ({ ...right(p), r: p.rr, s: 1 - span(t, 2.4, 2.6) + span(t, 4.55, 4.75) - span(t, 5.55, 5.7) + span(t, 8.2, 8.45, 'back') }) },
    {
      id: 'glass', layer: 'front',
      art: <g><path d="M-6-18 12 26" stroke={fill('wood')} strokeWidth={17} strokeLinecap="round" /><circle cx={-28} cy={-72} r={53} fill={CREAM} fillOpacity={0.25} stroke={INK} strokeWidth={19} /><circle cx={-28} cy={-72} r={53} fill="none" stroke={GOLD} strokeWidth={9} /><path d="M-62-82Q-56-104-36-108" fill="none" stroke={CREAM} strokeWidth={7} strokeLinecap="round" /></g>,
      at: (t, p) => ({ ...right(p), s: span(t, 2.55, 2.8, 'back') * (1 - span(t, 4.5, 4.7)) }),
    },
    { id: 'stamp', layer: 'front', art: <Stamp />, at: (t, p) => ({ ...right(p), s: span(t, 6.3, 6.5, 'back') * (1 - span(t, 7.25, 7.45)) }) },
    { id: 'badge', layer: 'front', art: <Badge />, at: [[0, { x: SHEET.x, y: 130, s: 0 }], [7.1, { s: 0, x: SHEET.x, y: 130, r: -20 }], [7.55, { s: 1.05, x: BODY + 75, y: 168, r: 4 }, 'back'], [8.15, { s: 1.05, x: BODY + 75, y: 168, r: 4 }], [8.45, { s: 0 }, 'in']] },
  ],
  visitors: [
    { name: 'Kit', colour: COLOURS.Kit, clicks: STARTS.map((s) => s - 0.1), keys: [[0, { x: -230, y: 0, o: 1 }], ...STARTS.map((s, i): Key<{ x: number; y: number; o: number }> => [s - 0.12, { x: -330 + i * 14, y: SHEET.y + ROWS[i] + 14 }]), [2.4, { y: 100, o: 1 }], [3, { x: -480, y: 220 }], [3.1, { o: 0 }], [7.7, { x: -480, y: -100, o: 0 }], [8, { o: 1 }], [8.6, { x: -230, y: 0 }]] },
    { name: 'Juno', colour: COLOURS.Juno, clicks: [5.55], keys: [[4.5, { x: -80, y: 340, o: 0 }], [4.7, { o: 1 }], [5.45, { x: -262, y: 240 }], [6, { x: -262, y: 240 }], [6.8, { x: -80, y: 340, o: 1 }], [7, { o: 0 }]] },
  ],
}
