'use client'

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Cursor } from './cursor'
import { PEOPLE, useInView, usePaused, useReduced, type Person } from './motion'

/**
 * Something that happens in a scene. With `to`, the cursor of `who` first moves to the element with that
 * `data-t`, and clicks it. Then `set` changes the scene.
 */
export interface Step<S> {
  who?: Person
  to?: string
  /** False only points at it. */
  click?: boolean
  set?: Partial<S>
  /** How long it stays like this. */
  ms?: number
}

interface Frame<S> {
  state: S
  at: Partial<Record<Person, string>>
  moving?: Person
  clicking?: Person
  ms: number
}

const MOVE = 800

function framesOf<S>(start: S, steps: Step<S>[]): Frame<S>[] {
  const frames: Frame<S>[] = [{ state: start, at: {}, ms: 900 }]
  for (const step of steps) {
    const last = frames[frames.length - 1]
    const state = { ...last.state, ...step.set }
    const at = step.who && step.to ? { ...last.at, [step.who]: step.to } : last.at
    if (at !== last.at) frames.push({ state: last.state, at, moving: step.who, ms: MOVE })
    frames.push({ state, at, clicking: at !== last.at && step.click !== false ? step.who : undefined, ms: step.ms ?? 1500 })
  }
  return frames
}

export interface SceneProps<S> {
  /** What happens, for screen readers. */
  label: string
  start: S
  steps: Step<S>[]
  /** What to show to people who don't want motion, when the end of the scene says little. */
  still?: Partial<S>
  height: number
  /** On phones, where things wrap. */
  tall?: number
  className?: string
  children: (state: S) => ReactNode
}

/** A drawing of Discord that is being used by a few people, over and over. `start` and `steps` have to stay the same objects. */
export function Scene<S extends object>({ label, start, steps, still, height, tall = height, className = '', children }: SceneProps<S>) {
  const ref = useRef<HTMLDivElement>(null)
  const frames = useMemo(() => framesOf(start, steps), [start, steps])
  const people = useMemo(() => [...new Set(steps.flatMap((s) => (s.who && s.to ? [s.who] : [])))], [steps])
  const [n, setN] = useState(0)
  const reduced = useReduced()
  const paused = usePaused()
  const seen = useInView(ref)
  const running = seen && !paused && !reduced
  const frame = frames[n]

  useEffect(() => {
    if (!running) return
    const timer = setTimeout(() => setN((n + 1) % frames.length), frame.ms)
    return () => clearTimeout(timer)
  }, [running, n, frame, frames.length])

  // Straight to the DOM: where things are is only known after they are drawn.
  const place = useCallback(() => {
    const box = ref.current
    if (!box) return
    const origin = box.getBoundingClientRect()
    for (const [i, who] of people.entries()) {
      const cursor = box.querySelector<HTMLElement>(`[data-cursor="${who}"] .live-cursor`)
      const outline = box.querySelector<HTMLElement>(`[data-outline="${who}"]`)
      const target = frame.at[who] && box.querySelector(`[data-t="${frame.at[who]}"]`)
      if (!cursor || !outline) continue
      outline.style.opacity = target && frame.moving !== who ? '1' : '0'
      // When what they clicked is gone, they leave.
      cursor.style.opacity = target || frame.clicking === who ? '1' : '0'
      if (!target) continue
      const r = target.getBoundingClientRect()
      const x = r.left - origin.left
      const y = r.top - origin.top
      // Everyone a bit further, so that they don't cover each other.
      const tip = x + r.width * (0.45 + i * 0.15)
      cursor.style.transform = `translate(${tip}px, ${y + r.height * 0.6}px)`
      Object.assign(outline.style, { left: `${x - 4}px`, top: `${y - 4}px`, width: `${r.width + 8}px`, height: `${r.height + 8}px` })
    }
  }, [frame, people])

  useLayoutEffect(() => {
    place()
    // Again when what just appeared has stopped moving.
    const timers = [160, 420].map((ms) => setTimeout(place, ms))
    const observer = new ResizeObserver(place)
    if (ref.current) observer.observe(ref.current)
    return () => {
      timers.forEach(clearTimeout)
      observer.disconnect()
    }
  }, [place])

  const last = frames[frames.length - 1]
  return (
    <div ref={ref} role="img" aria-label={label} className={`live-scene ${className}`} style={{ '--h': `${height}px`, '--tall': `${tall}px` } as CSSProperties}>
      {children(reduced ? { ...last.state, ...still } : frame.state)}
      {!reduced && people.map((who) => (
        <div key={who} data-cursor={who} className={frame.clicking === who ? 'live-click' : undefined}>
          <div data-outline={who} className="live-outline" style={{ '--live': PEOPLE[who] } as CSSProperties} />
          <Cursor who={who} />
        </div>
      ))}
    </div>
  )
}
