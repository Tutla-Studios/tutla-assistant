import type { Ref } from 'react'
import { PEOPLE, type Person } from './motion'

/** Somebody's cursor. Whoever draws it moves it. */
export function Cursor({ who, ref }: { who: Person; ref?: Ref<HTMLDivElement> }) {
  return (
    <div ref={ref} className="live-cursor" style={{ '--live': PEOPLE[who] } as React.CSSProperties}>
      <i className="live-ripple" />
      <svg width="17" height="19" viewBox="0 0 17 19"><path d="M1.5 1.5 15 8.2 8.8 10.4 6 17Z" fill="var(--live)" stroke="#0a0805" strokeWidth="1.6" strokeLinejoin="round" /></svg>
    </div>
  )
}
