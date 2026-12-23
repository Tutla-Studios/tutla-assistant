// Moves everything in the intro. One loop writes straight to the elements, so React has nothing to do while it plays.

import { acts } from '@/website/intro/acts'
import { bodyTransform, puppet, WIDTH } from './character'
import { bag } from '@/website/intro/acts/end'
import { blend, clamp, during, FIST, mix, OPEN, PLACE, REST, span, track, wave, type Motion, type Place, type Pose } from './motion'

/** The part of the stage that always fits on the screen. */
export const VIEW = { x: -500, y: -440, width: 1000, height: 800 }
/** Where he stands. */
const GROUND = 245
/** The stop after the last act, where he fills the screen. */
export const END = acts.length

const GRIN: Pose = { ...REST, y: 0, mouth: 187, curve: 74, open: 0.75, mouthY: -14, happy: 1, lx: -235, ly: -60, rx: 235, ry: -60, lr: -20, rr: 20 }
const SAD: Pose = {
  ...REST, y: 14, tall: 0.94, wide: 1.03, tilt: -3, bigL: 1.2, bigR: 1.2, lookY: 10, mouth: 105, curve: -42, mouthY: 14,
  lx: -225, ly: 175, rx: 225, ry: 175, lr: -170, rr: 170, lh: OPEN, rh: OPEN,
}
/** Seconds of being sad, of growing and of opening up. */
const [SADNESS, GROWING, OPENING] = [1.25, 0.6, 0.85]

const motion = (m: Motion) => {
  if (typeof m !== 'function') return track(PLACE, m)
  return (t: number, pose: Pose): Place => ({ ...PLACE, ...m(t, pose) })
}

function put(element: SVGElement, p: Place, also = '') {
  const o = clamp(p.o)
  element.style.display = o > 0.004 && p.s !== 0 ? '' : 'none'
  if (o <= 0.004) return
  element.setAttribute('transform', `${also}translate(${p.x} ${p.y}) rotate(${p.r}) scale(${p.s * p.sx} ${p.s * p.sy})`)
  element.style.opacity = o > 0.996 ? '' : String(o)
  if (p.draw !== 1) element.style.strokeDashoffset = String(1 - p.draw)
  else element.style.strokeDashoffset = ''
}

export interface Stage {
  /** `at` is the stop he is at, with fractions in between. */
  frame: (now: number, at: number) => void
  skip: () => void
  measure: () => void
}

interface Options {
  root: HTMLElement
  reduced: boolean
  /** He fills the screen: the page behind him can come. */
  onCovered: () => void
  onDone: () => void
}

export function createStage({ root, reduced, onCovered, onDone }: Options): Stage {
  const svg = root.querySelector<SVGSVGElement>('[data-stage]')!
  const box = svg.parentElement!
  const pose = puppet(svg)
  const waves = [...root.querySelectorAll<HTMLElement>('[data-wave]')]
  const bars = [...root.querySelectorAll<HTMLElement>('[data-bar]')]
  const texts = [...root.querySelectorAll<HTMLElement>('.intro-text')]
  const layers = [...svg.querySelectorAll<SVGElement>('[data-layers]')]
  const split = svg.querySelector<SVGElement>('[data-split]')!
  const quarters = [...split.children] as SVGElement[]

  const cast = acts.map((act, i) => ({
    act,
    time: 0,
    pose: track(REST, act.pose),
    props: act.props.map((prop) => {
      const element = svg.querySelector<SVGElement>(`[data-prop="${i}-${prop.id}"]`)!
      return {
        element,
        at: motion(prop.at),
        parts: Object.entries(prop.parts ?? {}).flatMap(([name, m]) => {
          const at = motion(m)
          return [...element.querySelectorAll<SVGElement>(`[data-part="${name}"]`)].map((part) => ({ element: part, at }))
        }),
      }
    }),
    visitors: act.visitors.map((visitor, v) => ({
      element: root.querySelector<HTMLElement>(`[data-visitor="${i}-${v}"] .live-cursor`)!,
      at: track({ x: 0, y: 0, o: 0 }, visitor.keys),
      clicks: visitor.clicks ?? [],
    })),
  }))
  const extras = bag.map(({ id }) => svg.querySelector<SVGElement>(`[data-prop="end-${id}"]`)!)
  const push = root.querySelector<HTMLElement>('[data-push] .live-cursor')!

  let view = { scale: 1, left: 0, top: 0, x: 0, y: 0, cover: 4 }
  const measure = () => {
    const r = box.getBoundingClientRect()
    const scale = Math.min(r.width / VIEW.width, r.height / VIEW.height)
    const left = (r.width - VIEW.width * scale) / 2 - VIEW.x * scale
    const top = (r.height - VIEW.height * scale) / 2 - VIEW.y * scale
    const [w, h] = [root.clientWidth, root.clientHeight]
    view = { scale, left, top, x: (w / 2 - r.left - left) / scale, y: (h / 2 - r.top - top) / scale, cover: (Math.max(w, h) * 1.3) / scale / WIDTH }
    root.style.setProperty('--ground', `${r.top + top + GROUND * scale}px`)
  }

  const pointer = { x: 0, y: 0 }
  const onPointer = (e: PointerEvent) => {
    pointer.x = (e.clientX / root.clientWidth) * 2 - 1.4
    pointer.y = (e.clientY / root.clientHeight) * 2 - 0.8
  }
  if (!reduced) root.addEventListener('pointermove', onPointer)

  let last = 0
  let lastAt = 0
  let speed = 0
  let gaze = { x: 0, y: 0 }
  let skipped = 0
  let covered = 0
  let done = false

  /** Under everything he does: breathing, swaying, blinking and looking around. */
  const alive = (p: Pose, now: number) => {
    const breath = wave(now, 2.9)
    p.y += breath * 5
    p.tall += breath * 0.012
    p.wide -= breath * 0.008
    p.tilt += wave(now, 5.3) * 1.3
    p.lx += wave(now, 3.7) * 5
    p.ly += wave(now, 2.3, 0.2) * 7
    p.rx += wave(now, 4.1, 0.5) * 5
    p.ry += wave(now, 2.6, 0.7) * 7
    p.lookX += wave(now, 7.3) * 3
    const blinking = 1 - Math.max(during(now % 3.7, 1.2, 1.36, 0.07), during(now % 5.3, 4, 4.16, 0.07))
    p.openL *= blinking
    p.openR *= blinking
    return p
  }

  function frame(now: number, at: number) {
    if (done) return
    const step = last ? Math.min(0.05, now - last) : 0
    speed = step ? mix(speed, clamp((at - lastAt) / step, -4, 4), 0.18) : 0
    ;[last, lastAt] = [now, at]
    gaze = { x: mix(gaze.x, pointer.x, 0.08), y: mix(gaze.y, pointer.y, 0.08) }
    const near = Math.min(END - 1, Math.round(at))
    const sad = skipped ? now - skipped : 0

    if (covered) {
      const x = (now - covered) / OPENING
      quarters.forEach((quarter, i) => {
        const far = span(x, i * 0.04, 0.88 + i * 0.04)
        const [sx, sy] = [i % 2 ? 1 : -1, i < 2 ? -1 : 1]
        quarter.setAttribute('transform', `translate(${sx * far * 390} ${sy * far * 190}) rotate(${sx * sy * far * 9} 256 256)`)
      })
      if (x >= 1) {
        done = true
        onDone()
      }
      return
    }

    const poses: (Pose | undefined)[] = cast.map((c, i) => {
      const away = Math.abs(at - i)
      if (away >= 1) {
        c.time = 0
        return undefined
      }
      if (i === near && !skipped) c.time += step
      const { from, to, still } = c.act
      const t = reduced ? still : c.time < to ? c.time : from + ((c.time - from) % (to - from))
      const p = c.pose(t)
      if (!reduced) {
        c.act.also?.(p, t)
        alive(p, now)
      }
      const coming = i - at
      const side = Math.sign(coming)
      c.props.forEach(({ element, at: where, parts }, k) => {
        // One after the other: thrown off on one side, flying in from the other.
        const late = (k / c.props.length) * 0.35
        const here = reduced ? Number(away < 0.5) : span(1 - away, 0.22 + late, 0.65 + late, 'back')
        const place = where(t, p)
        const fall = sad ? Math.max(0, sad - k * 0.04) ** 2 : 0
        put(element, { ...place, o: place.o * clamp(here * 4) }, here === 1 && !fall ? '' :
          `translate(${side * (1 - here) * 800} ${-Math.sin(clamp(1 - here) * Math.PI) * 170 + fall * 1500}) rotate(${side * (1 - here) * 30 + fall * (k % 2 ? 24 : -24)}) `)
        if (here > 0) for (const part of parts) put(part.element, part.at(t, p))
      })
      for (const { element, at: where, clicks } of c.visitors) {
        const v = where(t)
        element.style.opacity = String(skipped || reduced ? 0 : v.o * clamp(1 - away * 5))
        element.style.transform = `translate(${view.left + v.x * view.scale}px, ${view.top + v.y * view.scale}px)`
        element.classList.toggle('live-click', clicks.some((click) => t >= click && t < click + 0.5))
      }
      return p
    })
    for (const [i, c] of cast.entries()) if (!poses[i]) {
      for (const { element } of c.props) element.style.display = 'none'
      for (const { element } of c.visitors) element.style.opacity = '0'
    }

    const first = Math.floor(Math.min(at, END - 0.001))
    const ending = clamp(at - (END - 1))
    const between = reduced ? Math.round(at - first) : span(at - first, 0, 1)
    const grin = reduced ? GRIN : alive({ ...GRIN }, now)
    let p: Pose = { ...blend(poses[first] ?? REST, poses[first + 1] ?? grin, ending ? span(ending, 0.05, 0.4) : between) }
    if (!reduced) {
      p.tilt += speed * 5
      p.lx -= speed * 18
      p.rx -= speed * 18
      const watching = clamp(1 - at * 2)
      p.lookX += clamp(gaze.x, -1, 1) * 13 * watching
      p.lookY += clamp(gaze.y, -1, 1) * 11 * watching
    }

    // The things from all the acts circle around him, and he takes them in.
    const swirl = reduced ? 0 : ending
    extras.forEach((element, i) => {
      const angle = (i / extras.length) * 2 * Math.PI + swirl * 7 + now * 0.9
      const radius = mix(720, 335, span(swirl, 0.05, 0.35, 'out')) * (1 - span(swirl, 0.42, 0.6, 'in'))
      put(element, { ...PLACE, x: p.x + Math.cos(angle) * radius, y: p.y + Math.sin(angle) * radius * 0.8, r: Math.sin(angle) * 25, s: mix(0.2, 1, clamp(radius / 250)), o: skipped ? 0 : during(swirl, 0.05, 0.62, 0.08) })
    })

    let grow = reduced ? 0 : span(ending, 0.6, 1)
    if (skipped) {
      const down = span(sad, 0, 0.35)
      p = blend(p, { ...SAD, tear: clamp((sad - 0.3) / 0.8), y: SAD.y + wave(now, 0.16) * 2 * down }, down)
      const shove = span(sad, 1, SADNESS, 'out')
      p.x += shove * -60
      p.tilt -= shove * 16
      push.style.opacity = String(during(sad, 0.55, SADNESS + 0.1, 0.12))
      const x = mix(440, 205, span(sad, 0.65, 1, 'in')) + p.x + shove * -20
      push.style.transform = `translate(${view.left + x * view.scale}px, ${view.top + 20 * view.scale}px)`
      grow = Math.max(grow, span(sad, SADNESS, SADNESS + GROWING))
    }
    if (grow) {
      const size = p.size * (view.cover / p.size) ** grow
      const ratio = size / p.size
      p = { ...p, size, x: mix(p.x, view.x, grow), y: mix(p.y, view.y, grow), tilt: p.tilt * (1 - grow), wide: mix(p.wide, 1, grow), tall: mix(p.tall, 1, grow), lx: p.lx * ratio, ly: p.ly * ratio, rx: p.rx * ratio, ry: p.ry * ratio, lh: grow < 0.1 ? p.lh : FIST, rh: grow < 0.1 ? p.rh : FIST }
    }
    pose(p)

    // The texts move less than the pages, and are gone before they reach him.
    texts.forEach((text, i) => {
      const away = at - i
      text.style.opacity = String(clamp(1 - Math.abs(away) * 2.4))
      text.style.transform = reduced ? '' : `translateX(${clamp(away, -1, 1) * 70}%)`
    })
    waves.forEach((element, i) => {
      const moved = (reduced ? 0 : now * (i ? 26 : -17)) + at * (i ? 420 : 250)
      element.style.transform = `translateX(${-(((moved % 600) + 600) % 600)}px)`
    })
    for (const bar of bars) bar.style.opacity = String(1 - clamp(grow * 3))

    if (reduced && (at >= END - 0.5 || skipped)) {
      done = true
      root.dataset.phase = 'fade'
      onCovered()
      setTimeout(onDone, 300)
    } else if (grow >= 0.999) {
      covered = now
      split.setAttribute('transform', bodyTransform(p))
      split.style.display = ''
      for (const layer of layers) layer.style.display = 'none'
      root.dataset.phase = 'open'
      onCovered()
    }
  }

  return {
    frame,
    measure,
    skip() {
      if (skipped || covered) {
        done = true
        onCovered()
        onDone()
      } else {
        skipped = last || performance.now() / 1000
        root.dataset.leaving = ''
      }
    },
  }
}
