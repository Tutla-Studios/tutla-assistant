'use client'

import { useEffect, useRef, useState } from 'react'
import { useInView, usePaused, useReduced } from './motion'

/** Types a text once it is on the screen. The whole text takes up its room from the start, so nothing moves. Give it a key to start over. */
export function Typed({ text, speed = 38 }: { text: string; speed?: number }) {
  const ref = useRef<HTMLSpanElement>(null)
  const seen = useInView(ref, 0)
  const reduced = useReduced()
  const running = !usePaused() && seen
  const [typed, setTyped] = useState(0)
  useEffect(() => {
    if (!running || typed >= text.length) return
    const timer = setTimeout(() => setTyped(typed + 1), speed)
    return () => clearTimeout(timer)
  }, [running, typed, text, speed])
  const n = reduced ? text.length : typed
  return (
    <span ref={ref}>
      <span className="sr-only">{text}</span>
      <span aria-hidden>
        {text.slice(0, n)}
        <span style={{ visibility: 'hidden' }}>{text.slice(n)}</span>
      </span>
    </span>
  )
}

/** A heading whose words come in one by one. Goes inside a Reveal. */
export function Words({ text }: { text: string }) {
  return text.split(' ').map((word, i) => (
    <span key={i}><span className="live-word" style={{ transitionDelay: `${0.1 + i * 0.08}s` }}>{word}</span>{' '}</span>
  ))
}
