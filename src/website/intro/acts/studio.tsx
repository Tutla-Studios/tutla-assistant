import { COLOURS, during, FIST, left, right, span, THUMB, wave, type Act, type Key, type Place, type Pose } from '@/website/intro/motion'
import { BROWN, CREAM, fill, GOLD, INK, Label, line, SAND, TAN, WOOD } from '@/website/intro/paint'

const BODY = -150
const CANVAS = { x: 270, y: -50 }
const [W, H] = [290, 220]
/** The strokes of the sky, on the canvas. */
const SKY = [[-138, -88], [138, -70], [-138, -40], [138, -18], [-138, 8]]

const CAT = 'M-46 96C-50 50-36 34-28 26L-34-12-10 4H14L38-12 32 26C42 34 52 52 48 96Z'
export const Palette = () => <g><path d="M-76 8C-82-42-28-62 22-54C78-44 92-6 66 10C48 20 34 8 22 20C10 34 24 50-6 54C-44 58-72 40-76 8Z" fill={fill('wood')} {...line} />{[[-44, -16, SAND], [-12, -34, GOLD], [24, -32, BROWN], [54, -12, TAN], [-46, 18, INK]].map(([x, y, c]) => <circle key={x as number} cx={x} cy={y} r={11} fill={c as string} stroke={INK} strokeWidth={3} />)}</g>

/** His right hand when the tip of the brush is here on the canvas. */
const paint = (x: number, y: number) => ({ rx: CANVAS.x + x - 76 - BODY, ry: CANVAS.y + y + 34 })
const snip = (x: number, y: number) => ({ lx: CANVAS.x + x - 60 - BODY, ly: CANVAS.y + y + 10 })
const reset = (values: Partial<Place>): Key<Place> => [8.55, values, 'hold']

export const studio: Act = {
  title: 'I edit your pictures',
  text: 'A whole image studio inside a single Discord Embed- crop, cut out, caption, filters and undo.',
  from: 0, to: 9, still: 7.8,
  pose: [
    // Takes a look at it first.
    [0, { x: BODY, size: 0.86, lx: 170, ly: -70, lh: THUMB, rx: 215, ry: 110, rh: FIST, lr: 0, rr: 0, openR: 0, openL: 1, lookX: 20, lookY: -6, mouth: 84, curve: 16, open: 0, tilt: 4, tongue: 0, happy: 0 }],
    [0.45, { lx: 190, ly: -100 }], [0.9, { lx: 175, ly: -60, openR: 0, tilt: 4 }], [1.1, { openR: 1, lh: FIST }],
    // Paints, with his tongue out.
    [1.25, { lx: -225, ly: 90, ...paint(SKY[0][0], SKY[0][1]), tongue: 0, mouth: 84 }], [1.45, { tongue: 1, mouth: 110, curve: 30 }],
    ...SKY.slice(1).map(([x, y], i): Key<Pose> => [1.25 + (i + 1) * 0.36, paint(x, y), 'lin']), [2.7, { tilt: 8 }],
    [2.85, { ...paint(-120, 80) }], [3.2, paint(130, 70)], [3.4, paint(85, -62)], [3.55, paint(85, -50)], [3.75, paint(-20, 60)], [3.9, { ...paint(40, 20) }], [4.1, { ...paint(0, 80), tongue: 1, mouth: 110, curve: 30 }],
    // Cuts it out.
    [4.15, { lx: -225, ly: 90 }], [4.3, { tongue: 0, rx: 215, ry: 110, lookX: 20, lookY: -6, mouth: 60, curve: 6, tilt: 8 }], [4.5, snip(-62, 90)], [4.75, snip(-46, 20)], [4.95, snip(-34, -24)], [5.15, snip(34, -24)], [5.35, snip(60, 20)], [5.55, { ...snip(58, 90), mouth: 60, curve: 6 }],
    [5.95, { lx: -190, ly: 110, lookX: 18, lookY: -18, mouth: 70, open: 0.6, curve: 10 }], [6.2, { lookY: -6 }],
    // Proud of it.
    [6.5, { mouth: 150, curve: 50, open: 0, lookY: -10, tilt: 8 }], [7.2, { lx: -186, ly: 110, rx: 186, ry: 110, tilt: -6, mouth: 187, curve: 74, lookX: 18, happy: 0 }], [7.45, { happy: 1 }],
    [8.2, { happy: 1, tilt: -6, mouth: 187, curve: 74, lx: -186, ly: 110, rx: 186, ry: 110 }], [8.4, { happy: 0, lookY: -20 }], [8.6, { lh: THUMB, openR: 1 }],
    [9, { lx: 170, ly: -70, rx: 215, ry: 110, openR: 0, lookX: 20, lookY: -6, mouth: 84, curve: 16, tilt: 4 }],
  ],
  also(p, t) {
    p.y -= during(t, 7.4, 8.2) * Math.abs(wave(t, 0.7)) * 12
  },
  props: [
    {
      id: 'easel', layer: 'back',
      art: <g><path d="M0-170-105 262M0-170 105 262M0-150V240" stroke={INK} strokeWidth={22} strokeLinecap="round" /><path d="M0-170-105 262M0-170 105 262M0-150V240" stroke={WOOD} strokeWidth={12} strokeLinecap="round" /><rect x={-150} y={72} width={300} height={22} rx={8} fill={fill('wood')} {...line} /></g>,
      at: [[0, { x: CANVAS.x }]],
    },
    {
      id: 'canvas', layer: 'back',
      art: (
        <g>
          <rect x={-W / 2} y={-H / 2} width={W} height={H} rx={5} fill={CREAM} {...line} />
          <svg x={-W / 2} y={-H / 2} width={W} height={H} viewBox={`${-W / 2} ${-H / 2} ${W} ${H}`}>
            <g data-part="clear">{[...Array(40).keys()].map((i) => <rect key={i} x={-W / 2 + (i % 8) * 37} y={-H / 2 + Math.floor(i / 8) * 46} width={37} height={46} fill={(i + Math.floor(i / 8)) % 2 ? SAND : CREAM} />)}</g>
            <g data-part="scene">
              <path data-part="sky" pathLength={1} strokeDasharray={1} d={`M${SKY.map((p) => p.join(' ')).join('L')}`} fill="none" stroke={SAND} strokeWidth={66} strokeLinejoin="round" strokeLinecap="round" />
              <circle data-part="sun" r={24} fill={GOLD} />
              <g data-part="hills"><path d="M-150 120V20Q-95-30-40 24T60 10T150 22V120Z" fill={TAN} /><path d="M-150 120V66Q-70 30 0 62T150 54V120Z" fill={WOOD} /></g>
            </g>
            <g transform="translate(0 112)"><g data-part="cat"><g transform="translate(0 -96)"><path d={CAT} fill={INK} /><path d="M46 92C78 88 78 60 68 46" fill="none" stroke={INK} strokeWidth={13} strokeLinecap="round" /><circle cx={-10} cy={30} r={6} fill={GOLD} /><circle cx={16} cy={30} r={6} fill={GOLD} /></g></g></g>
            <path data-part="cut" pathLength={1} strokeDasharray={1} d="M-62 112C-66 60-50 44-42 38L-46-18-12 0H16L48-18 46 38C92 44 92 112 84 112" fill="none" stroke={CREAM} strokeWidth={6} strokeLinecap="round" />
          </svg>
          <rect x={-W / 2} y={-H / 2} width={W} height={H} rx={5} fill="none" {...line} />
          <g data-part="frame"><path d="M-165-130H165V130H-165ZM-140-105V105H140V-105Z" fill={fill('gold')} {...line} fillRule="evenodd" />{[[-152, -117], [152, -117], [-152, 117], [152, 117]].map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r={6} fill={WOOD} />)}</g>
          <g data-part="caption"><rect x={-110} y={-23} width={220} height={46} rx={9} fill={CREAM} {...line} strokeWidth={4} /><Label size={25}>monday, 8 am</Label></g>
        </g>
      ),
      at: [[0, { ...CANVAS, r: 0, s: 1 }], [5.98, { y: CANVAS.y }], [6.06, { y: CANVAS.y + 9 }], [6.2, { y: CANVAS.y }], [8.15, { y: CANVAS.y, r: 0 }], [8.35, { o: 1 }], [8.5, { y: -800, r: 14, o: 0 }, 'in'], [8.55, { y: CANVAS.y, r: 0, s: 0, o: 1 }, 'hold'], [8.95, { s: 1 }, 'back']],
      parts: {
        clear: [[0, { o: 0 }], [5.55, { o: 0 }], [5.6, { o: 1 }], reset({ o: 0 })],
        scene: [[0, { o: 1, y: 0 }], [5.55, { o: 1, y: 0 }], [5.9, { o: 0, y: 60 }, 'in'], reset({ o: 1, y: 0 })],
        sky: [[0, { draw: 0, o: 0 }], [1.25, { draw: 0, o: 0 }], [1.26, { o: 1 }], [2.69, { draw: 1 }, 'lin'], reset({ draw: 0, o: 0 })],
        hills: [[0, { y: 160 }], [2.8, { y: 160 }], [3.3, { y: 0 }, 'back'], reset({ y: 160 })],
        sun: [[0, { x: 85, y: -62, s: 0 }], [3.38, { s: 0 }], [3.6, { s: 1 }, 'back'], reset({ s: 0 })],
        cat: [[0, { sy: 0 }], [3.7, { sy: 0 }], [4.1, { sy: 1 }, 'back'], [7.4, { sy: 1 }], [7.55, { sy: 0.92 }], [7.75, { sy: 1 }, 'back'], reset({ sy: 0 })],
        cut: [[0, { draw: 0, o: 0 }], [4.5, { draw: 0, o: 0 }], [4.52, { o: 1 }], [5.55, { draw: 1 }, 'lin'], [5.9, { o: 1 }], [6.2, { o: 0 }], reset({ draw: 0, o: 0 })],
        frame: [[0, { y: -460, o: 0 }], [5.6, { y: -460, o: 0 }], [5.65, { o: 1 }], [6, { y: 0 }, 'in'], reset({ y: -460, o: 0 })],
        caption: [[0, { x: 120, y: -330, o: 0, r: 8 }], [6.2, { o: 0, x: 120, y: -330, r: 8 }], [6.4, { o: 1, x: 120, y: -330, r: 8 }], [7.05, { x: 0, y: -78, r: 0 }], reset({ o: 0, x: 120, y: -330, r: 8 })],
      },
    },
    { id: 'palette', layer: 'front', art: <Palette />, at: (t, p) => ({ ...left(p, -22, -26), r: wave(t, 3) * 4, s: span(t, 1.05, 1.35, 'back') * (1 - span(t, 3.95, 4.15)) }) },
    {
      id: 'brush', layer: 'front',
      art: <g transform="rotate(66)"><path d="M0 40V-54" stroke={INK} strokeWidth={17} strokeLinecap="round" /><path d="M0 40V-54" stroke={GOLD} strokeWidth={8} strokeLinecap="round" /><path d="M-11-52H11L9-66H-9Z" fill={fill('dark')} /><path d="M-10-66H10C12-80 4-88 0-94C-4-88-12-80-10-66Z" fill={TAN} stroke={INK} strokeWidth={4} /></g>,
      at: (t, p) => ({ ...right(p), s: 1 - span(t, 6.8, 7) + span(t, 8.35, 8.6, 'back') }),
    },
    {
      id: 'scissors', layer: 'front',
      art: <g>{([['up', 1], ['down', -1]] as const).map(([part, side]) => <g key={part} data-part={part}><g transform={`scale(1 ${side})`}><path d="M-18 14 66-9 70-2-8 22Z" fill={fill('sand')} {...line} strokeWidth={4} /><circle cx={-30} cy={22} r={17} fill="none" stroke={INK} strokeWidth={16} /><circle cx={-30} cy={22} r={17} fill="none" stroke={WOOD} strokeWidth={8} /></g></g>)}</g>,
      at: (t, p) => ({ ...left(p, 18, 0), r: -30 + span(t, 4.7, 5.5) * 70, s: span(t, 4.15, 4.35, 'back') * (1 - span(t, 5.6, 5.8)) }),
      parts: { up: (t) => ({ r: -Math.abs(wave(t, 0.5)) * 17 }), down: (t) => ({ r: Math.abs(wave(t, 0.5)) * 17 }) },
    },
  ],
  visitors: [
    { name: 'Juno', colour: COLOURS.Juno, clicks: [6.38, 7.1], keys: [[5.8, { x: 480, y: -430, o: 0 }], [6, { o: 1 }], [6.4, { x: CANVAS.x + 150, y: CANVAS.y - 322 }], [7.05, { x: CANVAS.x + 30, y: CANVAS.y - 70 }], [7.4, { x: CANVAS.x + 30, y: CANVAS.y - 70, o: 1 }], [8, { x: 480, y: 220 }], [8.1, { o: 0 }]] },
    { name: 'Kit', colour: COLOURS.Kit, clicks: [2.75, 3.35], keys: [[1.6, { x: -480, y: 300, o: 0 }], [1.8, { o: 1 }], [2.65, { x: -405, y: 25 }], [3, { x: -405, y: 25 }], [3.3, { x: -375, y: 28 }], [3.7, { x: -375, y: 28, o: 1 }], [4.3, { x: -480, y: 300 }], [4.4, { o: 0 }]] },
  ],
}
