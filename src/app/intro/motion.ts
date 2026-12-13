// How things move in the intro. Everything is a set of numbers at a moment in time, so any two moments can be blended.

import type { ReactNode } from 'react'

export type Ease = 'io' | 'in' | 'out' | 'back' | 'bounce' | 'lin' | 'hold'

const EASES: Record<Ease, (x: number) => number> = {
  io: (x) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2),
  in: (x) => x ** 3,
  out: (x) => 1 - (1 - x) ** 3,
  back: (x) => 1 + 2.7 * (x - 1) ** 3 + 1.7 * (x - 1) ** 2,
  bounce: (x) => {
    for (const [from, at, height] of [[0, 0, 0], [0.3636, 0.5455, 0.75], [0.7273, 0.8182, 0.9375], [0.9091, 0.9545, 0.9844]].reverse()) {
      if (x >= from) return 7.5625 * (x - at) ** 2 + height
    }
    return 1
  },
  lin: (x) => x,
  hold: (x) => (x < 1 ? 0 : 1),
}

export const clamp = (x: number, min = 0, max = 1) => Math.min(max, Math.max(min, x))
export const mix = (a: number, b: number, x: number) => a + (b - a) * x
/** How far `t` is between `from` and `to`, 0 to 1. */
export const span = (t: number, from: number, to: number, ease: Ease = 'io') => EASES[ease](clamp((t - from) / (to - from)))
/** 1 between `from` and `to`, 0 elsewhere, with soft edges. */
export const during = (t: number, from: number, to: number, soft = 0.25) => clamp(Math.min((t - from) / soft, (to - t) / soft))
export const wave = (t: number, every: number, shift = 0) => Math.sin((t / every + shift) * 2 * Math.PI)

/** From `at` seconds on, these values. What a key leaves out keeps going to the next key that has it. */
export type Key<V> = [at: number, values: Partial<V>, ease?: Ease]
export type Keys<V> = Key<V>[]

/** Turns keys into a function of time. Values that no key has come from `rest`. */
export function track<V extends object>(rest: V, keys: Keys<V>): (t: number) => V {
  const lines = new Map<keyof V, [number, number, Ease][]>()
  for (const [at, values, ease = 'io'] of keys) {
    for (const name of Object.keys(values) as (keyof V)[]) {
      if (!lines.has(name)) lines.set(name, [])
      // The shape of a hand changes at once.
      lines.get(name)!.push([at, values[name] as number, name === 'lh' || name === 'rh' ? 'hold' : ease])
    }
  }
  return (t) => {
    const now = { ...rest }
    for (const [name, line] of lines) {
      const next = line.findIndex(([at]) => at > t)
      const value = next === -1 ? line[line.length - 1][1]
        : next === 0 ? line[0][1]
          : mix(line[next - 1][1], line[next][1], span(t, line[next - 1][0], line[next][0], line[next][2]))
      now[name] = value as V[keyof V]
    }
    return now
  }
}

/** How he stands and looks. Positions are in units of the stage, the face in units of the logo (512 wide). */
export const REST = {
  x: 0, y: 0, tilt: 0, size: 1, wide: 1, tall: 1,
  // How far the floor under him is raised.
  floor: 0,
  // Eyes: how far open, how big, where they look, how round and happy (closed like ∩), how stern.
  openL: 1, openR: 1, bigL: 1, bigR: 1, lookX: 0, lookY: 0, happy: 0, stern: 0,
  // Mouth: half its width, how deep it curves (below 0 is sad), how far open, where it is.
  mouth: 187, curve: 66, open: 0, mouthX: 0, mouthY: 0, tongue: 0, tear: 0,
  // Hands, from his middle.
  lx: -250, ly: 100, lr: 0, rx: 250, ry: 100, rr: 0,
  // What they do: see HANDS.
  lh: 0, rh: 0,
}
export type Pose = typeof REST
export const HANDS = ['open', 'fist', 'point', 'thumb'] as const
export const [OPEN, FIST, POINT, THUMB] = [0, 1, 2, 3]

export function blend(a: Pose, b: Pose, x: number): Pose {
  if (x <= 0) return a
  if (x >= 1) return b
  const pose = { ...a }
  for (const name of Object.keys(REST) as (keyof Pose)[]) pose[name] = mix(a[name], b[name], x)
  // A hand is never something in between.
  const near = x < 0.5 ? a : b
  return { ...pose, lh: near.lh, rh: near.rh }
}

/** Where something is. `draw` is how much of a line is drawn, for paths with `pathLength={1}`. */
export interface Place { x: number; y: number; r: number; s: number; sx: number; sy: number; o: number; draw: number }
export const PLACE: Place = { x: 0, y: 0, r: 0, s: 1, sx: 1, sy: 1, o: 1, draw: 1 }
/** With a function, `pose` is how he stands at that moment, for things he holds. */
export type Motion = Keys<Place> | ((t: number, pose: Pose) => Partial<Place>)

/** Where his hands are on the stage. */
export const left = (pose: Pose, x = 0, y = 0) => ({ x: pose.x + pose.lx + x, y: pose.y + pose.ly + y })
export const right = (pose: Pose, x = 0, y = 0) => ({ x: pose.x + pose.rx + x, y: pose.y + pose.ry + y })

/** Something on the stage. The elements in `art` with a `data-part` can move by themselves. */
export interface Prop {
  id: string
  /** Behind him, in front of him, or also in front of his hands. */
  layer: 'back' | 'front' | 'top'
  art: ReactNode
  at: Motion
  parts?: Record<string, Motion>
  /** Left out on phones. */
  extra?: boolean
}

/** Somebody's cursor, at `keys` on the stage. It clicks at the moments in `clicks`. */
export interface Visitor {
  name: string
  colour: string
  keys: Keys<{ x: number; y: number; o: number }>
  clicks?: number[]
}

export interface Act {
  title: string
  text: string
  /** Seconds. What comes before `from` only happens when you arrive; after `to` it goes back to `from`. */
  from: number
  to: number
  /** The moment to show to people who don't want motion. */
  still: number
  pose: Keys<Pose>
  /** On top of the keys, for what repeats: waving, shaking, bobbing. Changes `pose`. */
  also?: (pose: Pose, t: number) => void
  props: Prop[]
  visitors: Visitor[]
}

/** Darker than on the homepage, for the light background. */
export const COLOURS = { Maple: '#91653d', Juno: '#5f442f', Kit: '#755237', Otto: '#6f6557', Wren: '#85603a', Spam: '#332217' }
