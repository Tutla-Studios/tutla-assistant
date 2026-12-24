import { COLOURS, during, FIST, left, mix, OPEN, right, span, wave, type Act } from '@/website/intro/motion'
import { CREAM, fill, GOLD, INK, Label, line, SAND, TAN, WOOD } from '@/website/intro/paint'

export const Shield = () => (
  <g>
    <path d="M0-112C28-92 62-84 92-84V0C92 60 46 98 0 118C-46 98-92 60-92 0V-84C-62-84-28-92 0-112Z" fill={fill('wood')} {...line} strokeWidth={6} />
    <path d="M0-88C22-74 48-67 70-66V0C70 46 36 76 0 93C-36 76-70 46-70 0V-66C-48-67-22-74 0-88Z" fill={fill('gold')} />
    <path d="M-30 2-7 27 34-24" fill="none" stroke={INK} strokeWidth={15} strokeLinecap="round" strokeLinejoin="round" />
  </g>
)

const Letter = () => (
  <g><rect x={-54} y={-36} width={108} height={72} rx={8} fill={fill('sand')} {...line} /><path d="M-52-32 0 8 52-32" fill="none" {...line} /><g transform="rotate(-8)"><rect x={-35} y={-2} width={70} height={27} rx={5} fill={INK} /><Label y={12} size={19} colour={CREAM}>SPAM</Label></g></g>
)

const BIN = { x: 400, y: 190 }
/** Along the floor and over the edge of the bin. */
const binned = (t: number, from: number, x: number, at: number) => {
  const slide = span(t, from, at, 'in')
  const jump = span(t, at, at + 0.4, 'lin')
  return { x: mix(mix(x, 270, slide), BIN.x, jump), y: 225 - Math.sin(jump * Math.PI * 0.72) * 190, r: slide * 90 + jump * 200, s: 1 - jump * 0.45, o: jump < 1 ? 1 : 0 }
}

export const moderation: Act = {
  title: 'I keep spammers out.',
  text: 'I delete what breaks your rules, keep a case for every warning and ban, and count what your staff do.',
  from: 0, to: 8.6, still: 1.6,
  pose: [
    [0, { x: -10, lx: -250, ly: 55, rx: 245, ry: 110, lh: FIST, rh: FIST, rr: 0, lr: 0, stern: 0.6, openL: 0.9, openR: 0.9, mouth: 90, curve: -6, mouthX: 0, lookX: 0, lookY: 0, open: 0, tilt: 0, happy: 0 }],
    // Keeps watch.
    [0.4, { lookX: -24, tilt: -4 }, 'out'], [0.65, { lookX: -24 }], [0.95, { lookX: 24, tilt: 4 }, 'out'], [1.15, { lookX: 24, tilt: 4 }],
    // The first one, from the left.
    [1.45, { lookX: -24, lx: -290, ly: 10, tilt: -5 }, 'out'], [1.75, { lx: -300, ly: 5 }], [1.83, { lx: -258 }, 'out'], [2.05, { lx: -285, ly: 20, tilt: -2 }], [2.35, { lookX: -24, lx: -285, ly: 20 }],
    // Two from the right: somebody sneaking in, and another letter.
    [2.6, { lookX: 24 }], [2.75, { lx: -285, ly: 20 }], [3.02, { lx: 285, ly: 0, rx: 190, ry: 170, tilt: 7 }, 'in'], [3.12, { lx: 325 }, 'out'], [3.35, { lx: 285 }], [3.75, { lx: 290, ly: 10 }], [3.83, { lx: 258 }, 'out'], [4.1, { lx: 285, ly: 10, lookX: 24, tilt: 5 }],
    // Sweeps up.
    [4.45, { lx: -280, ly: 100, rx: -330, ry: 70, lookX: -22, lookY: 14, rr: 10, tilt: -5, stern: 0.6, mouth: 90, curve: -6 }], [4.6, { lh: OPEN }], [5.7, { rx: 250, ry: 70, rr: -22, lookX: 22, lookY: 10, tilt: 6, mouth: 80, curve: 10 }, 'in'], [6.1, { rx: 250, ry: 70, rr: -22, lookX: 24 }],
    // Dusts off his hands.
    [6.5, { rh: OPEN, rx: 52, ry: 165, rr: -80, lx: -52, ly: 165, lr: 80, lookX: 0, lookY: 0, tilt: 0, stern: 0.35, openL: 0.65, openR: 1, mouth: 118, curve: 40, mouthX: 36 }],
    [7.6, { rx: 52, ry: 165, rr: -80, lx: -52, ly: 165, lr: 80, stern: 0.35, openL: 0.65, openR: 1, mouth: 118, curve: 40, mouthX: 36 }],
    [8, { lx: -275, ly: 130, lr: 0, rx: 245, ry: 110, rr: 0, lh: FIST, rh: FIST, lookX: -12 }],
    [8.6, { lx: -250, ly: 55, stern: 0.6, openL: 0.9, openR: 0.9, mouth: 90, curve: -6, mouthX: 0, lookX: 0 }],
  ],
  also(p, t) {
    const dusting = during(t, 6.5, 7.6)
    p.ly += dusting * wave(t, 0.36) * 24
    p.ry -= dusting * wave(t, 0.36) * 24
    p.rr += during(t, 4.5, 5.8) * wave(t, 0.4) * 9
  },
  props: [
    {
      id: 'bin', layer: 'back',
      art: (
        <g>
          <path d="M-58-50H58L46 68H-46Z" fill={fill('dark')} {...line} />{[-22, 0, 22].map((x) => <path key={x} d={`M${x * 1.15}-30 ${x} 50`} stroke={WOOD} strokeWidth={6} strokeLinecap="round" />)}
          <g transform="translate(62 -54)"><g data-part="lid"><rect x={-130} y={-13} width={136} height={17} rx={8} fill={fill('wood')} {...line} /><path d="M-78-14V-26H-46V-14" fill="none" {...line} /></g></g>
        </g>
      ),
      at: [[0, { ...BIN, sy: 1 }], [6.28, { sy: 1 }], [6.36, { sy: 0.86 }], [6.55, { sy: 1 }, 'back']],
      parts: { lid: [[0, { r: 0 }], [4.7, { r: 0 }], [5, { r: 82 }, 'back'], [6.1, { r: 82 }], [6.3, { r: 0 }, 'in']] },
    },
    {
      id: 'lock', layer: 'back', extra: true,
      art: (
        <g><g data-part="shackle"><path d="M-28 30V-30A28 28 0 0 1 28-30V30" fill="none" stroke={INK} strokeWidth={22} /><path d="M-28 30V-30A28 28 0 0 1 28-30V30" fill="none" stroke={TAN} strokeWidth={12} /></g><rect x={-50} y={-8} width={100} height={78} rx={14} fill={fill('gold')} {...line} /><circle cy={24} r={10} fill={INK} /><path d="M0 24V46" stroke={INK} strokeWidth={8} strokeLinecap="round" /></g>
      ),
      at: (t) => ({ x: 370, y: -300, r: wave(t, 4.3) * 4 + during(t, 7.1, 7.5, 0.1) * wave(t, 0.14) * 7 }),
      parts: { shackle: [[0, { y: -24, r: 0 }], [7.05, { y: -24 }], [7.15, { y: 0 }, 'in'], [8.2, { y: 0 }], [8.5, { y: -24 }, 'back']] },
    },
    {
      id: 'letter1', layer: 'front', art: <Letter />,
      at: (t) => {
        if (t > 4.75) return binned(t, 4.75, -410, 5.45)
        const fly = span(t, 1.15, 1.78, 'lin')
        const drop = span(t, 1.78, 2.3, 'lin')
        return { x: mix(mix(-640, -390, fly), -410, drop), y: mix(mix(-250, 0, fly), 225, drop ** 2) - Math.sin(drop * Math.PI) * 70, r: fly * 20 - drop * 380, o: fly * 6 }
      },
    },
    {
      id: 'letter2', layer: 'front', art: <Letter />,
      at: (t) => {
        if (t > 5.2) return binned(t, 5.2, 230, 5.65)
        const fly = span(t, 3.25, 3.78, 'lin')
        const drop = span(t, 3.78, 4.3, 'lin')
        return { x: mix(mix(820, 385, fly), 230, drop), y: mix(mix(-260, -10, fly), 225, drop ** 2) - Math.sin(drop * Math.PI) * 90, r: -fly * 20 + drop * 380, o: fly * 6 }
      },
    },
    {
      id: 'broom', layer: 'front',
      art: <g><path d="M0-130V98" stroke={INK} strokeWidth={19} strokeLinecap="round" /><path d="M0-130V98" stroke={GOLD} strokeWidth={10} strokeLinecap="round" /><path d="M-22 88H22L52 168H-52Z" fill={fill('sand')} {...line} />{[-22, 0, 22].map((x) => <path key={x} d={`M${x * 0.6} 112 ${x} 160`} stroke={WOOD} strokeWidth={4} strokeLinecap="round" />)}<rect x={-27} y={80} width={54} height={18} rx={6} fill={fill('dark')} /></g>,
      at: (t, p) => ({ ...right(p), r: p.rr, s: span(t, 4.15, 4.45, 'back') * (1 - span(t, 6.1, 6.35)) }),
    },
    {
      id: 'shield', layer: 'top', art: <Shield />,
      // In his left hand, or against his side when he needs both.
      at: (t, p) => {
        const parked = span(t, 4.3, 4.6) * (1 - span(t, 7.85, 8.15))
        const hand = left(p, -8, -8)
        return { x: mix(hand.x, -345, parked), y: mix(hand.y, 140, parked), r: mix(wave(t, 4.3) * 3, -14, parked), s: 1 + during(t, 1.74, 1.95, 0.08) * 0.1 + during(t, 3, 3.2, 0.08) * 0.12 }
      },
    },
    { id: 'hit', layer: 'top', art: <g>{[0, 1, 2, 3, 4].map((i) => <path key={i} d="M0-30V-58" transform={`rotate(${i * 72})`} stroke={SAND} strokeWidth={10} strokeLinecap="round" />)}{[0, 1, 2, 3, 4].map((i) => <path key={i} d="M0-30V-58" transform={`rotate(${i * 72 + 36})`} stroke={WOOD} strokeWidth={8} strokeLinecap="round" />)}</g>,
      at: (t) => [[1.76, -365, 0], [3.04, 365, -20], [3.78, 360, 0]].map(([at, x, y]) => ({ x, y, s: 0.5 + span(t, at, at + 0.3, 'out') * 1.1, o: during(t, at, at + 0.34, 0.1) })).find((hit) => hit.o > 0) ?? { o: 0 } },
  ],
  visitors: [
    { name: 'free gifts!!', colour: COLOURS.Spam, keys: [[1.9, { x: 500, y: -190, o: 0 }], [2.1, { o: 1 }], [2.5, { x: 440, y: -90 }], [3.02, { x: 375, y: -20 }], [3.4, { x: 640, y: -330, o: 1 }, 'out'], [3.45, { o: 0 }]] },
    { name: 'Wren', colour: COLOURS.Wren, clicks: [7.05], keys: [[6.1, { x: 480, y: -100, o: 0 }], [6.3, { o: 1 }], [6.95, { x: 385, y: -280 }], [7.5, { x: 385, y: -280 }], [8.1, { x: 480, y: -90, o: 1 }], [8.3, { o: 0 }]] },
  ],
}
