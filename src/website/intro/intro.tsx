'use client'

import { useEffect, useRef, useState } from 'react'
import { Cursor } from '@/website/live/cursor'
import '@/website/live/live.css'
import { useReduced } from '@/website/live/motion'
import { blocks } from '@/website/shared/logo'
import { acts } from '@/website/intro/acts'
import { bag } from '@/website/intro/acts/end'
import { Character } from './character'
import { COOKIE } from './cookie'
import { clamp, span, type Prop } from './motion'
import { Gradients } from './paint'
import { createStage, END, VIEW } from './stage'
import './intro.css'

/** The four quarters in which he opens up, in the 512 units of the logo. */
const QUARTERS = ['M0 0H296V270H0Z', blocks.top, blocks.bottom, 'M208 270H512V512H208Z']

const Things = ({ props, of }: { props: Pick<Prop, 'id' | 'art' | 'extra'>[]; of: number | 'end' }) =>
  props.map((prop) => <g key={prop.id} data-extra={prop.extra || undefined}><g data-prop={`${of}-${prop.id}`} style={{ display: 'none' }}>{prop.art}</g></g>)

const Layer = ({ layer }: { layer: Prop['layer'] }) => acts.map((act, i) => <Things key={i} of={i} props={act.props.filter((p) => p.layer === layer)} />)

/**
 * He introduces himself and acts out what the bot can do, one page per feature. Scrolling sideways goes through
 * the pages. After the last one he fills the screen and opens up.
 */
export function Intro({ onCovered, onDone }: { onCovered: () => void; onDone: () => void }) {
  const root = useRef<HTMLDivElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const controls = useRef<{ go: (page: number) => void; skip: () => void }>(null)
  const reduced = useReduced()
  const [page, setPage] = useState(0)

  useEffect(() => {
    const [box, scroll] = [root.current!, scroller.current!]
    const finish = () => {
      document.cookie = `${COOKIE}=1; path=/; SameSite=Lax`
      onCovered()
    }
    // Straight to the part of the page that the link is for.
    if (location.hash) {
      onCovered()
      onDone()
      return
    }
    const stage = createStage({ root: box, reduced, onCovered: finish, onDone })
    box.dataset.ready = ''
    stage.measure()
    const observer = new ResizeObserver(stage.measure)
    observer.observe(box)

    const where = () => scroll.scrollLeft / (scroll.clientWidth || 1)
    let trip: { from: number; to: number; start: number; seconds: number } | undefined
    const stop = () => {
      trip = undefined
      scroll.style.scrollSnapType = ''
    }
    const go = (to: number) => {
      if (box.dataset.leaving === '') return
      to = clamp(to, 0, END)
      // Snapping would pull back while it moves.
      scroll.style.scrollSnapType = 'none'
      const from = where()
      trip = { from, to, start: performance.now(), seconds: reduced ? 0.001 : to === END ? 2.1 : 0.85 + Math.min(1, Math.abs(to - from) - 1) * 0.25 }
    }
    const next = (by: number) => go(Math.round(trip?.to ?? where()) + by)
    controls.current = { go, skip: stage.skip }

    // A mouse wheel goes up and down: one page for each time it's turned.
    let wheeled = 0
    let turned = 0
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return stop()
      e.preventDefault()
      const now = performance.now()
      const quiet = now - wheeled > 140
      wheeled = now
      if (Math.abs(e.deltaY) < 4 || !(quiet || now - turned > 1700) || now - turned < 450) return
      turned = now
      next(Math.sign(e.deltaY))
    }
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return
      const onButton = e.target instanceof HTMLButtonElement && (e.key === ' ' || e.key === 'Enter')
      const keys: Record<string, () => void> = {
        ArrowRight: () => next(1), ArrowDown: () => next(1), PageDown: () => next(1), ' ': () => next(1),
        ArrowLeft: () => next(-1), ArrowUp: () => next(-1), PageUp: () => next(-1),
        Home: () => go(0), End: () => go(END - 1), Escape: stage.skip,
      }
      if (onButton || !keys[e.key]) return
      e.preventDefault()
      keys[e.key]()
    }
    box.addEventListener('wheel', onWheel, { passive: false })
    scroll.addEventListener('touchstart', stop, { passive: true })
    window.addEventListener('keydown', onKey)

    let request = 0
    const loop = (now: number) => {
      if (trip) {
        const x = (now - trip.start) / 1000 / trip.seconds
        scroll.scrollLeft = (trip.from + (trip.to - trip.from) * span(x, 0, 1)) * scroll.clientWidth
        if (x >= 1) stop()
      }
      const at = where()
      setPage(Math.min(END, Math.round(at)))
      stage.frame(now / 1000, at)
      request = requestAnimationFrame(loop)
    }
    request = requestAnimationFrame(loop)
    return () => {
      cancelAnimationFrame(request)
      observer.disconnect()
      box.removeEventListener('wheel', onWheel)
      scroll.removeEventListener('touchstart', stop)
      window.removeEventListener('keydown', onKey)
    }
  }, [reduced, onCovered, onDone])

  return (
    <div ref={root} className="intro" role="dialog" aria-modal aria-label="Introduction">
      {/* Nothing to see without scripts, only in the way. */}
      <noscript><style>{'.intro { display: none !important; } html { overflow: auto !important; }'}</style></noscript>
      <div className="intro-ground" aria-hidden><div data-wave /><div data-wave /></div>

      <div ref={scroller} className="intro-track" tabIndex={-1}>
        {acts.map((act, i) => (
          <section key={act.title} className="intro-page" aria-label={`${i + 1} of ${acts.length}`}>
            {/* Not headings: they come before the h1 of the page, which is the real start of it. */}
            <div className="intro-text"><p className="intro-title">{act.title}</p><p>{act.text}</p></div>
          </section>
        ))}
        <div className="intro-page" />
      </div>

      <div className="intro-bar top" data-bar>
        <span className="intro-brand">tutla<span>.assistant</span></span>
        <button type="button" className="intro-skip" onClick={() => controls.current?.skip()}>Skip intro</button>
      </div>
      <div className="intro-bar bottom" data-bar>
        <div className="intro-dots">
          {acts.map((act, i) => (
            <button key={act.title} type="button" aria-label={`Page ${i + 1}: ${act.title}`} aria-current={page === i ? 'step' : undefined} onClick={() => controls.current?.go(i)}><i /></button>
          ))}
        </div>
        <button type="button" className="intro-next" onClick={() => controls.current?.go(page + 1)}>{page < END - 1 ? 'Next' : "Let's go"}</button>
      </div>

      <div className="intro-stage" aria-hidden>
        <svg data-stage viewBox={`${VIEW.x} ${VIEW.y} ${VIEW.width} ${VIEW.height}`}>
          <Gradients />
          <defs>{QUARTERS.map((d, i) => <clipPath key={i} id={`intro-quarter-${i}`}><path d={d} /></clipPath>)}</defs>
          <g data-layers><Layer layer="back" /></g>
          <g data-layers><Character front={<><Layer layer="front" /><Things of="end" props={bag} /></>} /></g>
          <g data-layers><Layer layer="top" /></g>
          <g data-split style={{ display: 'none' }}>
            {QUARTERS.map((_, i) => <g key={i}><g clipPath={`url(#intro-quarter-${i})`}><use href="#intro-him" /></g></g>)}
          </g>
        </svg>
        {acts.map((act, i) => act.visitors.map((v, n) => <div key={`${i}-${n}`} data-visitor={`${i}-${n}`}><Cursor name={v.name} colour={v.colour} /></div>))}
        <div data-push><Cursor name="You" colour="#332217" /></div>
      </div>
    </div>
  )
}
