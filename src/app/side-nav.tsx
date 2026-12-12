'use client'

import { useEffect, useRef, type JSX, type SVGProps } from 'react'

export interface NavSection {
  title: string
  items: { id: string; label: string; Icon: (props: SVGProps<SVGSVGElement>) => JSX.Element }[]
}

/** The design system's sidebar, with more than one section. Links, so a page can be opened in a new tab. */
export function SideNav({ sections, active, counts = {}, onOpen }: { sections: NavSection[]; active: string; counts?: Record<string, number>; onOpen: (id: string) => void }) {
  const ref = useRef<HTMLElement>(null)
  // On a phone it's a bar that scrolls sideways: bring the open page into view.
  useEffect(() => {
    const nav = ref.current
    const item = nav?.querySelector<HTMLElement>('[aria-current]')
    if (nav && item) nav.scrollLeft += item.getBoundingClientRect().left - nav.getBoundingClientRect().left - (nav.clientWidth - item.offsetWidth) / 2
  }, [active])
  return (
    <aside ref={ref} className="tutla-sidebar server-nav">
      {sections.map(({ title, items }) => (
        <div key={title}>
          <div className="tutla-sidebar-title">{title}</div>
          <nav aria-label={title}>
            {items.map(({ id, label, Icon }) => (
              <a
                key={id}
                href={`?tab=${id}`}
                aria-current={id === active ? 'page' : undefined}
                onClick={(e) => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
                  e.preventDefault()
                  onOpen(id)
                }}
              >
                <Icon width={16} height={16} style={{ flexShrink: 0 }} />
                {label}
                {counts[id] > 0 && <span className="server-nav-count">{counts[id]}</span>}
              </a>
            ))}
          </nav>
        </div>
      ))}
    </aside>
  )
}
