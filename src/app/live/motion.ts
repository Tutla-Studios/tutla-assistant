import { useEffect, useState, useSyncExternalStore, type RefObject } from 'react'

// Whether things on the homepage move: not when the visitor paused them, or asked their device for less motion.

let paused = false
let covered = false
const listeners = new Set<() => void>()

function update() {
  document.documentElement.classList.toggle('live-paused', paused || covered)
  listeners.forEach((tell) => tell())
}

export function togglePaused() {
  paused = !paused
  update()
}

/** While the intro is in front of the page, everything waits. */
export function setCovered(value: boolean) {
  covered = value
  update()
}

const onPause = (tell: () => void) => {
  listeners.add(tell)
  return () => void listeners.delete(tell)
}
export const usePaused = () => useSyncExternalStore(onPause, () => paused || covered, () => false)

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
