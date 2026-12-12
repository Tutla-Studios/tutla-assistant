import { useEffect, useState, useSyncExternalStore, type RefObject } from 'react'

// Whether things on the homepage move: not when the visitor paused them, or asked their device for less motion.

let paused = false
const listeners = new Set<() => void>()

export function togglePaused() {
  paused = !paused
  document.documentElement.classList.toggle('live-paused', paused)
  listeners.forEach((tell) => tell())
}

const onPause = (tell: () => void) => {
  listeners.add(tell)
  return () => void listeners.delete(tell)
}
export const usePaused = () => useSyncExternalStore(onPause, () => paused, () => false)

const REDUCED = '(prefers-reduced-motion: reduce)'
const onReduced = (tell: () => void) => {
  const query = window.matchMedia(REDUCED)
  query.addEventListener('change', tell)
  return () => query.removeEventListener('change', tell)
}
export const useReduced = () => useSyncExternalStore(onReduced, () => window.matchMedia(REDUCED).matches, () => false)

/** Whether an element is on the screen, so that what nobody sees can stand still. */
export function useInView(ref: RefObject<Element | null>, amount = 0.3): boolean {
  const [seen, setSeen] = useState(false)
  useEffect(() => {
    if (!ref.current) return
    const observer = new IntersectionObserver(([entry]) => setSeen(entry.isIntersecting), { threshold: amount })
    observer.observe(ref.current)
    return () => observer.disconnect()
  }, [ref, amount])
  return seen
}

/** The people whose cursors are on the page. Quiet colours, close to the gold of the theme. */
export const PEOPLE = {
  Maple: '#c99a6b', Juno: '#9fb0a6', Kit: '#b5b07c',
  Fern: '#cdb17f', Otto: '#a89a86', Wren: '#bb9254',
} as const
export type Person = keyof typeof PEOPLE
