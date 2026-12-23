import { COLOURS, during, FIST, left, mix, OPEN, right, span, wave, type Act, type Key, type Place } from '@/website/intro/motion'
import { Button, CREAM, fill, GOLD, INK, Label, line, SAND, TAN, WOOD } from '@/website/intro/paint'

export const Trophy = () => (
  <g>
    <path d="M-46-62H-74C-78-20-58-4-38-4M46-62H74C78-20 58-4 38-4" fill="none" stroke={INK} strokeWidth={17} strokeLinecap="round" /><path d="M-46-62H-74C-78-20-58-4-38-4M46-62H74C78-20 58-4 38-4" fill="none" stroke={TAN} strokeWidth={8} strokeLinecap="round" />
    <path d="M-50-78H50C50-18 34 12 0 14C-34 12-50-18-50-78Z" fill={fill('gold')} {...line} /><path d="M-9 14H9V38H-9Z" fill={WOOD} {...line} /><rect x={-38} y={38} width={76} height={24} rx={6} fill={fill('dark')} {...line} />
    <path d="M0-62 7-46 24-45 11-34 15-17 0-26-15-17-11-34-24-45-7-46Z" fill={CREAM} />
  </g>
)

const Slip = ({ name }: { name: string }) => <g><path d="M-50-20H50V20H-50Z" fill={CREAM} {...line} strokeWidth={4} /><Label size={24}>{name}</Label></g>

const DRUM = { x: -335, y: 115 }
const ENTER = { x: -320, y: -330 }
const NAMES = ['Juno', 'Kit', 'Maple']
const CLICKS = [0.95, 1.6, 2.25]
const turns = (t: number) => span(t, 2.95, 4.35) * 720
const crank = (t: number) => ({ x: DRUM.x + Math.cos((turns(t) * Math.PI) / 180) * 44, y: DRUM.y + Math.sin((turns(t) * Math.PI) / 180) * 44 })
const cranking: Key<{ lx: number; ly: number }>[] = [...Array(17).keys()].map((i) => {
  const t = 2.95 + (i / 16) * 1.4
  return [t, { lx: crank(t).x, ly: crank(t).y }, 'lin']
})
const GIFT = { x: 265, y: 178 }

/** Bits of paper that fly out of the gift and come down. */
const CONFETTI = [...Array(16).keys()].map((i) => {
  const angle = -Math.PI / 2 + ((i / 15) * 2 - 1) * 1.25
  const force = 560 + ((i * 37) % 5) * 70
  const at = 5.5 + (i % 3) * 0.04
  return {
    id: `confetti${i}`, layer: 'top' as const, extra: i % 2 === 1,
    art: i % 3 ? <rect x={-11} y={-6} width={22} height={12} rx={3} fill={[GOLD, WOOD, SAND][i % 3]} stroke={INK} strokeWidth={2.5} /> : <circle r={8} fill={TAN} stroke={INK} strokeWidth={2.5} />,
    at: (t: number): Partial<Place> => {
      const s = Math.max(0, t - at)
      const slow = (1 - Math.exp(-1.7 * s)) / 1.7
      return { x: GIFT.x + Math.cos(angle) * force * slow + wave(s, 1.1, i / 7) * 14 * Math.min(1, s), y: 120 + Math.sin(angle) * force * 1.5 * slow + 175 * s * s, r: s * (200 + i * 30), sy: Math.cos(s * (5 + (i % 4))), o: during(t, at, 7.9, 0.12) }
    },
  }
})

export const giveaways: Act = {
  title: 'I run your giveaways',
  text: 'Members enter with a button and I draw the winners on time. You can ask for a role, and reroll.',
  from: 0, to: 9, still: 6.7,
  pose: [
    // What's in it?
    [0, { lx: -250, ly: 110, lh: OPEN, rx: 265, ry: -10, rh: OPEN, rr: 0, lookX: 20, lookY: -8, tilt: 7, mouth: 46, curve: 14, mouthX: 24, open: 0, openL: 1, openR: 1, bigL: 1, bigR: 1, happy: 0 }],
    [1.25, { rx: 265, ry: -10, lookX: 20, lookY: -8, tilt: 7, mouth: 46, curve: 14, mouthX: 24 }], [1.6, { rx: 265, ry: 120, tilt: 4, lookY: 10 }], [1.85, { rx: 250, ry: 90, lookX: -20, lookY: 0, mouth: 150, curve: 50, mouthX: 0, tilt: -2 }],
    // Draws a name.
    [2.5, { lx: -250, ly: 110, lh: FIST }], ...cranking, [2.96, { lookX: -20, lookY: 12, tilt: -5, mouth: 100, curve: 20 }],
    [4.35, { lookX: -20, lookY: 12, mouth: 100, curve: 20, tilt: -5 }], [4.6, { lx: DRUM.x, ly: DRUM.y + 10 }], [4.95, { lx: -245, ly: -75, lookX: -16, lookY: -4, tilt: 0, open: 0 }, 'back'],
    [5.15, { bigL: 1.3, bigR: 1.3, mouth: 42, curve: 4, open: 1, tall: 1.05 }, 'back'], [5.45, { bigL: 1.3, bigR: 1.3, mouth: 42, curve: 4, open: 1, lookX: -16, tall: 1.05, rx: 250, ry: 90 }],
    // There it is!
    [5.7, { lookX: 14, happy: 0, bigL: 1, bigR: 1, mouth: 187, curve: 72, open: 0.9, tall: 1, rx: 262, ry: 60 }], [5.95, { happy: 1 }], [6.35, { rx: 262, ry: -60, tilt: -4 }, 'back'],
    [7.1, { happy: 1, lx: -245, ly: -75 }], [7.3, { happy: 0, lookX: 20, open: 0.3 }], [7.55, { rx: 262, ry: -60, lx: -250, ly: 60 }], [7.8, { rx: 300, ry: -90, rr: 25, tilt: 6 }, 'back'],
    // Until next time.
    [8.1, { lh: OPEN, rr: 0, lookX: 18, lookY: 8, open: 0 }], [8.4, { rx: 265, ry: 110, mouth: 187, curve: 72 }], [9, { lx: -250, ly: 110, rx: 265, ry: -10, lookX: 20, lookY: -8, tilt: 7, mouth: 46, curve: 14, mouthX: 24 }],
  ],
  also(p, t) {
    p.rx += during(t, 0.1, 1.2) * wave(t, 0.2) * 14
    p.y -= during(t, 5.8, 7.2) * Math.abs(wave(t, 0.6)) * 20
    p.lr += during(t, 5, 7, 0.2) * wave(t, 0.5) * 8
  },
  props: [
    {
      id: 'enter', layer: 'back',
      art: <g><Button width={210}>Enter</Button><g transform="translate(112 -24)"><circle r={26} fill={fill('gold')} {...line} strokeWidth={4} />{[12, 13, 14, 15].map((n, i) => <g key={n} data-part={`n${i}`}><Label size={22}>{n}</Label></g>)}</g></g>,
      at: [[0, { ...ENTER, s: 1 }], ...CLICKS.flatMap((c): Key<Place>[] => [[c, { s: 1 }], [c + 0.07, { s: 0.9 }], [c + 0.22, { s: 1 }, 'back']])],
      parts: Object.fromEntries([0, 1, 2, 3].map((i) => [`n${i}`, (t: number) => ({ o: (t > 8.5 ? 0 : CLICKS.filter((c) => t > c).length) === i ? 1 : 0 })])),
    },
    {
      id: 'drum', layer: 'back',
      art: (
        <g>
          <path d="M-58 132 0 10 58 132" fill="none" stroke={INK} strokeWidth={22} strokeLinecap="round" strokeLinejoin="round" /><path d="M-58 132 0 10 58 132" fill="none" stroke={WOOD} strokeWidth={12} strokeLinecap="round" strokeLinejoin="round" />
          <g data-part="drum"><circle r={88} fill={SAND} fillOpacity={0.9} {...line} strokeWidth={7} />{[20, 100, 170, 250, 310].map((a, i) => <rect key={a} x={-20} y={-9} width={40} height={18} rx={3} fill={i % 2 ? CREAM : GOLD} stroke={INK} strokeWidth={3} transform={`rotate(${a}) translate(${44 + (i % 2) * 12} 0) rotate(${a * 2})`} />)}<path d="M0-88V88M-88 0H88" stroke={INK} strokeWidth={4} opacity={0.35} /><path d="M0 0H44" stroke={INK} strokeWidth={14} strokeLinecap="round" /><circle cx={44} r={12} fill={TAN} {...line} /></g>
        </g>
      ),
      at: [[0, DRUM]], parts: { drum: (t) => ({ r: turns(t) }) },
    },
    ...NAMES.map((name, i) => ({
      id: `slip${i}`, layer: 'front' as const, art: <Slip name={name} />,
      at: (t: number): Partial<Place> => {
        const fall = span(t, CLICKS[i] + 0.05, CLICKS[i] + 0.65, 'lin')
        return { x: mix(ENTER.x, DRUM.x, fall) - Math.sin(fall * Math.PI) * 60, y: mix(ENTER.y, DRUM.y - 40, fall ** 2), r: fall * 340, s: 1 - fall * 0.5, o: during(t, CLICKS[i] + 0.05, CLICKS[i] + 0.66, 0.08) }
      },
    })),
    { id: 'winner', layer: 'top', art: <Slip name="Kit" />, at: (t, p) => ({ ...left(p, 0, -62), r: -7 + p.lr, s: mix(0.5, 1.45, span(t, 4.6, 5, 'back')), o: during(t, 4.6, 7.5, 0.12) }) },
    { id: 'trophy', layer: 'front', art: <Trophy />,
      at: (t, p) => {
        const rise = span(t, 5.65, 6.3, 'out')
        const hand = right(p, 0, -62)
        const away = span(t, 7.75, 8.25, 'in')
        return { x: mix(mix(GIFT.x, hand.x, rise), 640, away), y: mix(mix(GIFT.y, hand.y, rise), -330, away), s: mix(0.5, 1.1, rise), r: wave(t, 0.9) * 6 * rise + away * 40, o: during(t, 5.6, 8.3, 0.1) }
      } },
    {
      id: 'gift', layer: 'front',
      art: (
        <g>
          <path d="M-72-28H72V66H-72Z" fill={fill('gold')} {...line} /><path d="M-14-28H14V66H-14Z" fill={fill('dark')} />
          <g data-part="lid"><path d="M0-60C-12-104-62-100-52-72C-46-58-16-58 0-60C16-58 46-58 52-72C62-100 12-104 0-60Z" fill={fill('wood')} {...line} /><rect x={-84} y={-62} width={168} height={38} rx={8} fill={fill('gold')} {...line} /><rect x={-14} y={-60} width={28} height={34} fill={fill('dark')} /></g>
        </g>
      ),
      // In his hand, or on the floor.
      at: (t, p) => {
        const down = span(t, 1.25, 1.65) * (1 - span(t, 8.4, 8.95))
        const hand = right(p, 8, -92)
        const tense = during(t, 5, 5.5, 0.3)
        return { x: mix(hand.x, GIFT.x, down) + tense * wave(t, 0.1) * 5, y: mix(hand.y, GIFT.y, down), r: mix(wave(t, 0.2) * 9 * during(t, 0.1, 1.2) + 6, 0, down), sy: 1 - tense * 0.12 }
      },
      parts: { lid: [[0, { x: 0, y: 0, r: 0, o: 1 }], [5.48, { x: 0, y: 0, r: 0, o: 1 }], [5.95, { x: 90, y: -330, r: 150 }, 'out'], [6.6, { x: 170, y: 140, r: 320, o: 1 }, 'in'], [6.7, { o: 0 }], [8, { x: 0, y: -420, r: 0, o: 0 }, 'hold'], [8.05, { o: 1 }], [8.35, { y: 0 }, 'bounce']] },
    },
    ...CONFETTI,
  ],
  visitors: [
    { name: 'Kit', colour: COLOURS.Kit, clicks: [CLICKS[1], 7.2], keys: [[0, { x: 60, y: -400, o: 0 }], [0.8, { x: 60, y: -400, o: 0 }], [1, { o: 1 }], [1.5, { x: ENTER.x + 20, y: ENTER.y + 8 }], [1.8, { x: ENTER.x + 20, y: ENTER.y + 8 }], [2.5, { x: -100, y: -300, o: 1 }], [2.7, { o: 0 }], [6.3, { x: 480, y: 120, o: 0 }], [6.5, { o: 1 }], [7.1, { x: 290, y: -110 }], [7.75, { x: 300, y: -130, o: 1 }], [8.25, { x: 660, y: -320 }, 'in'], [8.3, { o: 0 }]] },
    { name: 'Juno', colour: COLOURS.Juno, clicks: [CLICKS[0]], keys: [[0, { x: -480, y: -180, o: 0 }], [0.2, { o: 1 }], [0.85, { x: ENTER.x - 30, y: ENTER.y + 6 }], [1.15, { x: ENTER.x - 30, y: ENTER.y + 6, o: 1 }], [1.6, { x: -480, y: -180 }], [1.7, { o: 0 }]] },
    { name: 'Maple', colour: COLOURS.Maple, clicks: [CLICKS[2]], keys: [[1.4, { x: -440, y: -140, o: 0 }], [1.6, { o: 1 }], [2.15, { x: ENTER.x - 10, y: ENTER.y + 8 }], [2.5, { x: ENTER.x - 10, y: ENTER.y + 8, o: 1 }], [3.1, { x: -460, y: -160 }], [3.2, { o: 0 }]] },
  ],
}
