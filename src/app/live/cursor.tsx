import type { Ref } from 'react'
import { PEOPLE, type Person } from './motion'

/** Somebody's cursor. Whoever draws it moves it. With `name`, it has their name next to it. */
export function Cursor({ who, colour = PEOPLE[who!], name, ref }: { ref?: Ref<HTMLDivElement> } & ({ who: Person; colour?: undefined; name?: undefined } | { who?: undefined; colour: string; name: string })) {
  return (
    <div ref={ref} className="live-cursor" style={{ '--live': colour } as React.CSSProperties}>
      <i className="live-ripple" />
      <svg width="17" height="19" viewBox="0 0 17 19"><path d="M1.5 1.5 15 8.2 8.8 10.4 6 17Z" fill="var(--live)" stroke="#0a0805" strokeWidth="1.6" strokeLinejoin="round" /></svg>
      {name && <b className="live-name">{name}</b>}
    </div>
  )
}
