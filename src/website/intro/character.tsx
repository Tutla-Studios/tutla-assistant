import type { ReactNode } from 'react'
import { blocks, DARK, LIGHT, LogoGradients } from '@/website/shared/logo'
import { clamp, HANDS, mix, type Pose } from './motion'
import { CREAM, GOLD, INK } from './paint'

/** How wide he is on the stage, with size 1. */
export const WIDTH = 380
const SCALE = WIDTH / 512

// The face is there twice, in both colours: each is only visible on the blocks of the other colour.
// So the colours change exactly where the blocks do, whatever face he makes.
function Face({ colour }: { colour: string }) {
  const stroke = { stroke: colour, strokeLinecap: 'round', strokeLinejoin: 'round' } as const
  return (
    <g data-face fill={colour}>
      {['L', 'R'].map((side) => <g key={side}><path data-eye={side} /><path data-closed={side} fill="none" strokeWidth={24} {...stroke} /></g>)}
      <path data-mouth strokeWidth={42} {...stroke} />
    </g>
  )
}

/** One mitten, seen from the back, with the fingers up. This is the right one. */
const Mitten = ({ shape }: { shape: (typeof HANDS)[number] }) => (
  <g data-hand={shape} fill={INK} stroke={CREAM} strokeWidth={9} strokeLinejoin="round" style={{ paintOrder: 'stroke' }}>
    {shape === 'open' && <path d="M-31 8C-31-8-33-30-30-42A10 10 0 0 1-10-43L-9-52A11 11 0 0 1 12-52L12-42A10 10 0 0 1 32-38C34-20 34-2 31 12C28 38-26 38-31 8ZM-29 12C-40 2-50-4-54-12A10 10 0 0 1-40-25C-34-20-31-14-28-8" />}
    {shape === 'fist' && <><path d="M-35-4C-38-24-28-34-18-32C-12-38-2-38 3-33C10-38 20-36 23-28C34-28 38-16 36 0C35 24 24 36 2 36C-22 36-33 22-35-4Z" /><path d="M-17-29V-10M4-31V-10M23-25V-8M-30 4C-18-4 2-2 8 6" fill="none" strokeWidth={4} strokeLinecap="round" opacity={0.75} /></>}
    {shape === 'point' && <path d="M-12-26V-66A13 13 0 0 1 14-66V-28C44-26 42 36 2 34C-40 34-42-18-12-26Z" />}
    {shape === 'thumb' && <path d="M-30-4C-22-14-16-28-16-52A13 13 0 0 1 10-54C12-42 10-32 8-24C42-28 44 34 4 34C-34 35-42 8-30-4Z" />}
  </g>
)

const Hand = ({ side }: { side: 'l' | 'r' }) => (
  <g data-side={side}><g transform={side === 'l' ? 'scale(-1 1)' : undefined}>{HANDS.map((shape) => <Mitten key={shape} shape={shape} />)}</g></g>
)

/** The logo, with a face that can change and two hands. What is in `front` goes between him and his hands. */
export function Character({ front }: { front: ReactNode }) {
  const id = 'intro-'
  return (
    <>
      <ellipse data-shadow cy={258} rx={150} ry={17} fill={INK} opacity={0.14} />
      <g data-body>
        <g id={`${id}him`} data-him>
          <LogoGradients id={id} />
          <defs><clipPath id={`${id}light`}><path d={blocks.top} /><path d={blocks.bottom} /></clipPath></defs>
          <clipPath id={`${id}round`}><rect width={512} height={512} rx={64} /></clipPath>
          <g clipPath={`url(#${id}round)`}>
            <path fill={`url(#${id}dark)`} d="M0 0H512V512H0Z" />
            <Face colour={LIGHT} />
            <path fill={`url(#${id}top)`} d={blocks.top} />
            <path fill={`url(#${id}bottom)`} d={blocks.bottom} />
            <g clipPath={`url(#${id}light)`}><Face colour={DARK} /></g>
            <path data-tongue d="M-30 0H30V26A30 30 0 0 1-30 26ZM0 2V24" fill={GOLD} stroke={INK} strokeWidth={6} strokeLinejoin="round" />
            <path data-tear d="M0-26C14-6 18 4 18 12A18 18 0 0 1-18 12C-18 4-14-6 0-26Z" fill={CREAM} stroke={INK} strokeWidth={6} />
          </g>
          <rect data-edge x={2} y={2} width={508} height={508} rx={62} fill="none" stroke={INK} strokeWidth={6} />
        </g>
      </g>
      {front}
      <Hand side="l" />
      <Hand side="r" />
    </>
  )
}

/** Where he is, as a transform for something that is drawn in the 512 units of the logo. */
export const bodyTransform = (p: Pose) =>
  `translate(${p.x} ${p.y}) rotate(${p.tilt}) scale(${p.size * p.wide * SCALE} ${p.size * p.tall * SCALE}) translate(-256 -256)`

const n = (x: number) => Math.round(x * 10) / 10

function eyes(p: Pose, side: 'L' | 'R') {
  const [middle, open, big] = side === 'L' ? [168, p.openL, p.bigL] : [344, p.openR, p.bigR]
  const [x, y, r] = [middle + p.lookX, 160 + p.lookY, 31 * big]
  // To a happy eye: first it closes, then it bends up.
  const closing = clamp(open * (1 - p.happy * 2))
  const bend = clamp(p.happy * 2 - 1)
  const closed = r * closing < 9
  return {
    closed,
    // A stern eye is flat on top, and lower on the inside.
    eye: `M${n(x - r)} ${n(y)}A${n(r)} ${n(r * closing * (1 - p.stern * 0.95))} 0 0 1 ${n(x + r)} ${n(y)}A${n(r)} ${n(r * closing)} 0 0 1 ${n(x - r)} ${n(y)}Z`,
    turn: `rotate(${n(p.stern * (side === 'L' ? 15 : -15))} ${n(x)} ${n(y)})`,
    line: `M${n(x - r)} ${n(y + bend * 14)}Q${n(x)} ${n(y - bend * 40)} ${n(x + r)} ${n(y + bend * 14)}`,
  }
}

function mouth(p: Pose) {
  const [x, y] = [256 + p.mouthX, 349 + p.mouthY - Math.min(0, p.curve) * 0.9]
  // A smile opens downwards, and a small mouth becomes round.
  const round = clamp(1 - p.mouth / 110) * 34
  const top = mix(p.curve, Math.min(p.curve, 8) - round, p.open) * 1.333
  const bottom = (p.curve + p.open * 78) * 1.333
  const [from, to, bend] = [n(x - p.mouth), n(x + p.mouth), p.mouth * 0.9]
  return `M${from} ${n(y)}C${n(x - bend)} ${n(y + top)} ${n(x + bend)} ${n(y + top)} ${to} ${n(y)}C${n(x + bend)} ${n(y + bottom)} ${n(x - bend)} ${n(y + bottom)} ${from} ${n(y)}Z`
}

/** Finds the parts of the character once, and returns a function that puts him in a pose. */
export function puppet(root: SVGSVGElement) {
  const one = (selector: string) => root.querySelector<SVGElement>(selector)!
  const all = (selector: string) => [...root.querySelectorAll<SVGElement>(selector)]
  const [body, shadow, tongue, tear] = [one('[data-body]'), one('[data-shadow]'), one('[data-tongue]'), one('[data-tear]')]
  const sides = (['L', 'R'] as const).map((side) => ({ side, open: all(`[data-eye="${side}"]`), closed: all(`[data-closed="${side}"]`) }))
  const mouths = all('[data-mouth]')
  const hands = (['l', 'r'] as const).map((side) => ({ side, element: one(`[data-side="${side}"]`), shapes: HANDS.map((shape) => one(`[data-side="${side}"] [data-hand="${shape}"]`)) }))

  return (p: Pose) => {
    body.setAttribute('transform', bodyTransform(p))
    const height = clamp(1 + p.y / 700, 0.2, 1)
    shadow.setAttribute('transform', `translate(${p.x} ${-p.floor}) scale(${height * p.size} 1)`)
    for (const { side, open, closed } of sides) {
      const e = eyes(p, side)
      for (const path of open) {
        path.setAttribute('d', e.closed ? '' : e.eye)
        path.setAttribute('transform', e.turn)
      }
      for (const path of closed) path.setAttribute('d', e.closed ? e.line : '')
    }
    const d = mouth(p)
    for (const path of mouths) path.setAttribute('d', d)
    tongue.setAttribute('transform', `translate(${256 + p.mouthX + p.mouth * 0.35} ${349 + p.mouthY + p.curve * 0.9}) scale(${p.tongue})`)
    tear.setAttribute('transform', `translate(${168 + p.lookX - 16} ${200 + p.tear * 130}) scale(${clamp(p.tear * 5)})`)
    tear.style.opacity = String(clamp((1 - p.tear) * 4))
    for (const { side, element, shapes } of hands) {
      const [x, y, r, shape] = side === 'l' ? [p.lx, p.ly, p.lr, p.lh] : [p.rx, p.ry, p.rr, p.rh]
      element.setAttribute('transform', `translate(${p.x + x} ${p.y + y}) rotate(${r})`)
      shapes.forEach((s, i) => { s.style.display = i === Math.round(shape) ? '' : 'none' })
    }
  }
}
