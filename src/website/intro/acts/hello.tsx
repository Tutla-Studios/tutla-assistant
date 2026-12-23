import { COLOURS, during, OPEN, POINT, span, wave, type Act } from '@/website/intro/motion'
import { fill, GOLD, INK, Label, line } from '@/website/intro/paint'

const Sparkle = () => <path d="M0-34Q4-4 34 0Q4 4 0 34Q-4 4-34 0Q-4-4 0-34Z" fill={fill('gold')} {...line} strokeWidth={4} />
const twinkle = (every: number, shift: number) => (t: number) => ({ s: 0.35 + 0.65 * Math.abs(wave(t, every, shift)), r: wave(t, every * 2) * 30 })

const waving = { rx: 275, ry: -105, rr: 12, tilt: -4, open: 0.55 }

export const hello: Act = {
  title: "Hello, I'm Tutla Assistant.",
  text: "Here's what I can do",
  from: 2, to: 10, still: 2,
  pose: [
    // Falls in and bounces.
    [0, { y: -950, tall: 1.12, wide: 0.92, mouth: 60, curve: 10, open: 0.6, lx: -235, ly: -170, rx: 235, ry: -170, tilt: 0, happy: 0, openR: 1, lookX: 0, rr: 0, lr: 0, rh: OPEN }],
    [0.55, { y: 12, tall: 1.12, wide: 0.92, lx: -235, ly: -170, rx: 235, ry: -170 }, 'in'],
    [0.66, { y: 42, tall: 0.76, wide: 1.17 }, 'out'],
    [0.7, { mouth: 60, curve: 10, open: 0.6 }],
    [0.9, { y: -70, tall: 1.06, wide: 0.97 }, 'out'],
    [1.1, { lx: -250, ly: 110, mouth: 187, curve: 66, open: 0.1, rx: 250, ry: 60, tilt: 0 }],
    [1.25, { y: 0, tall: 0.92, wide: 1.06 }, 'in'],
    [1.5, { tall: 1, wide: 1, rr: 0 }, 'out'],
    [1.65, waving, 'back'],
    [3.3, { open: 0.55 }], [3.8, { open: 0 }],
    [4, waving], [4.5, { rx: 250, ry: 100, rr: 0, tilt: 5, open: 0 }],
    // Winks.
    [4.6, { openR: 1 }], [4.74, { openR: 0 }], [5.2, { openR: 0, tilt: 5 }], [5.36, { openR: 1 }],
    // This way!
    [5.45, { rx: 250, ry: 100, rr: 0, rh: POINT, lookX: 0 }], [5.8, { rx: 295, ry: 15, rr: 90, lookX: 18, tilt: 3 }, 'back'],
    [7.1, { rx: 295, ry: 15, rr: 90, lookX: 18 }], [7.5, { rx: 250, ry: 100, rr: 0, lookX: 0, tilt: 0, rh: OPEN }],
    // Somebody tickles him.
    [7.8, { happy: 0, open: 0 }], [8.05, { happy: 1, open: 0.8 }], [9.2, { happy: 1, open: 0.8, rx: 250, ry: 100, rr: 0, tilt: 0 }], [9.45, { happy: 0 }],
    [10, { ...waving, lx: -250, ly: 110 }, 'back'],
  ],
  also(p, t) {
    const waves = Math.max(during(t, 1.5, 4.1), span(t, 9.6, 10))
    p.rr += waves * wave(t, 0.5) * 21
    p.rx += waves * wave(t, 0.5) * 13
    p.rx += during(t, 5.8, 7.1) * Math.abs(wave(t, 0.9)) * 24
    const giggles = during(t, 7.95, 9.3)
    p.y -= giggles * Math.abs(wave(t, 0.36)) * 14
    p.tilt += giggles * wave(t, 0.36) * 4
    p.lx += giggles * 70
    p.rx -= giggles * 70
  },
  props: [
    {
      id: 'bubble', layer: 'back',
      art: (
        <g>
          <path d="M-85-48H85A22 22 0 0 1 107-26V26A22 22 0 0 1 85 48H62L72 86L22 48H-85A22 22 0 0 1-107 26V-26A22 22 0 0 1-85-48Z" fill={fill('sand')} {...line} />
          <g data-part="hi"><Label size={44}>Hi!</Label></g>
          <g data-part="go"><Label size={29}>This way!</Label></g>
        </g>
      ),
      at: [[0, { x: -270, y: -300, s: 0, r: -8 }], [1.6, { s: 0 }], [1.95, { s: 1 }, 'back'], [4.1, { s: 1 }], [4.35, { s: 0 }, 'in'], [5.75, { s: 0 }], [6.05, { s: 1 }, 'back'], [7.2, { s: 1 }], [7.45, { s: 0 }, 'in'], [9.65, { s: 0 }], [10, { s: 1 }, 'back']],
      parts: { hi: [[0, { o: 1 }], [5, { o: 0 }, 'hold'], [9, { o: 1 }, 'hold']], go: [[0, { o: 0 }], [5, { o: 1 }, 'hold'], [9, { o: 0 }, 'hold']] },
    },
    { id: 'spark1', layer: 'back', extra: true, art: <Sparkle />, at: (t) => ({ ...twinkle(2, 0)(t), x: 390, y: -270, o: span(t, 1.4, 1.8) }) },
    { id: 'spark2', layer: 'back', art: <Sparkle />, at: (t) => ({ ...twinkle(2, 0.3)(t), x: -420, y: -60, o: span(t, 1.5, 1.9) }) },
    { id: 'spark3', layer: 'back', extra: true, art: <circle r={13} fill={GOLD} stroke={INK} strokeWidth={4} />, at: (t) => ({ ...twinkle(4, 0.1)(t), x: 430, y: -120, o: span(t, 1.6, 2) }) },
  ],
  visitors: [
    { name: 'Kit', colour: COLOURS.Kit, clicks: [7.9, 8.45], keys: [[6.7, { x: 480, y: 300, o: 0 }], [6.9, { o: 1 }], [7.8, { x: 60, y: 40 }], [8.9, { x: 80, y: 60 }], [9.7, { x: 480, y: 320, o: 1 }], [9.9, { o: 0 }]] },
  ],
}
