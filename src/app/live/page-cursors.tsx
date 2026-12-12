'use client'

import { useEffect, useRef } from 'react'
import { Cursor } from './cursor'
import { PEOPLE, togglePaused, usePaused, useReduced, type Person } from './motion'

const WHO: Person[] = ['Fern', 'Otto', 'Wren']

/**
 * People looking around on the page. They go to the elements with `data-live` that are on the screen and select
 * them; `data-live="text"` is selected like text. Goes directly in the element that has all of them, which needs `position: relative`.
 */
export function PageCursors() {
  const ref = useRef<HTMLDivElement>(null)
  const paused = usePaused()
  const reduced = useReduced()
  const running = !paused && !reduced

  useEffect(() => {
    const layer = ref.current
    const page = layer?.parentElement
    if (!layer || !page || !running) return
    let stopped = false
    const timers = new Set<ReturnType<typeof setTimeout>>()
    const wait = (ms: number) => new Promise<void>((done) => {
      const timer = setTimeout(() => {
        timers.delete(timer)
        done()
      }, ms)
      timers.add(timer)
    })
    const busy = new Set<HTMLElement>()
    const random = (min: number, max: number) => min + Math.random() * (max - min)

    const onScreen = (e: HTMLElement) => {
      const r = e.getBoundingClientRect()
      return r.width > 0 && r.top > 80 && r.bottom < window.innerHeight - 10
    }
    const pick = (last: HTMLElement | undefined) => {
      const all = [...page.querySelectorAll<HTMLElement>('[data-live]')].filter(
        // Not what the visitor is pointing at themselves.
        (e) => e !== last && !busy.has(e) && onScreen(e) && !e.closest('.reveal:not(.in)') && !e.matches(':hover'),
      )
      return all[Math.floor(Math.random() * all.length)]
    }

    const release = (e: HTMLElement) => {
      e.classList.remove('live-on')
      busy.delete(e)
    }

    async function wander(cursor: HTMLElement, who: Person, delay: number) {
      let x = random(0.2, 0.8) * page!.clientWidth
      let y = window.scrollY + window.innerHeight
      let last: HTMLElement | undefined
      const go = (toX: number, toY: number) => {
        const ms = Math.min(1500, Math.max(450, Math.hypot(toX - x, toY - y) * 1.6))
        ;[x, y] = [toX, toY]
        cursor.style.transitionDuration = `${ms}ms, .3s`
        cursor.style.transform = `translate(${x}px, ${y}px)`
        return wait(ms)
      }
      await wait(delay)
      while (!stopped) {
        const target = pick(last)
        if (!target) {
          cursor.style.opacity = '0'
          await wait(700)
          continue
        }
        last = target
        busy.add(target)
        cursor.style.opacity = '1'
        const origin = page!.getBoundingClientRect()
        const r = target.getBoundingClientRect()
        const [left, top] = [r.left - origin.left, r.top - origin.top]
        const text = target.dataset.live === 'text'
        target.style.setProperty('--live', PEOPLE[who])
        await go(left + (text ? 0 : r.width * random(0.35, 0.8)), top + r.height * (text ? 0.6 : random(0.35, 0.75)))
        if (stopped || !onScreen(target)) {
          release(target)
          continue
        }
        target.classList.add('live-on')
        if (text) await go(left + r.width, top + r.height * 0.7)
        else {
          cursor.classList.add('live-click')
          await wait(350)
          cursor.classList.remove('live-click')
        }
        await wait(random(900, 2000))
        release(target)
        await wait(random(150, 900))
      }
    }

    // Fewer where there is less room.
    const count = window.innerWidth < 700 ? 1 : window.innerWidth < 1100 ? 2 : 3
    const cursors = [...layer.querySelectorAll<HTMLElement>('.live-cursor')].slice(0, count)
    cursors.forEach((cursor, i) => void wander(cursor, WHO[i], 1200 + i * 900))
    return () => {
      stopped = true
      timers.forEach(clearTimeout)
      busy.forEach((e) => e.classList.remove('live-on'))
      cursors.forEach((c) => {
        c.style.opacity = '0'
        c.classList.remove('live-click')
      })
    }
  }, [running])

  return <div ref={ref} aria-hidden className="live-layer">{WHO.map((who) => <Cursor key={who} who={who} />)}</div>
}

/** Stops everything that moves by itself. */
export function PauseButton() {
  const paused = usePaused()
  const reduced = useReduced()
  if (reduced) return null
  return (
    <button type="button" className="live-pause" onClick={togglePaused}>
      <svg width="11" height="11" viewBox="0 0 12 12" fill="currentColor" aria-hidden>
        {paused ? <path d="M2 1v10l9-5Z" /> : <path d="M2 1h3v10H2ZM7 1h3v10H7Z" />}
      </svg>
      {paused ? 'Play animations' : 'Pause animations'}
    </button>
  )
}
