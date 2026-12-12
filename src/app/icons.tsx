import type { SVGProps } from 'react'

// Minimal inline icons (the design system doesn't bundle an icon set).
const base = (p: SVGProps<SVGSVGElement>): SVGProps<SVGSVGElement> => ({
  width: 18,
  height: 18,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
  ...p,
})

type P = SVGProps<SVGSVGElement>

export const IconTerminal = (p: P) => <svg {...base(p)}><polyline points="4 17 10 11 4 5" /><line x1="12" y1="19" x2="20" y2="19" /></svg>
export const IconBot = (p: P) => <svg {...base(p)}><rect x="3" y="11" width="18" height="10" rx="2" /><circle cx="12" cy="5" r="2" /><path d="M12 7v4" /><line x1="8" y1="16" x2="8" y2="16" /><line x1="16" y1="16" x2="16" y2="16" /></svg>
export const IconWrench = (p: P) => <svg {...base(p)}><path d="M14.7 6.3a4 4 0 0 0-5.6 5L3 17.4V21h3.6l6.1-6.1a4 4 0 0 0 5-5.6l-2.4 2.4-2.1-2.1Z" /></svg>
export const IconImage = (p: P) => <svg {...base(p)}><rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="9" cy="9" r="2" /><path d="m21 15-5-5L5 21" /></svg>
export const IconSpark = (p: P) => <svg {...base(p)}><path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M5.6 18.4l2.8-2.8M15.6 8.4l2.8-2.8" /></svg>
export const IconCoin = (p: P) => <svg {...base(p)}><circle cx="12" cy="12" r="9" /><path d="M14.5 9a2.5 2.5 0 0 0-2.5-1.5c-1.4 0-2.5.8-2.5 2s1.1 1.7 2.5 2 2.5.8 2.5 2-1.1 2-2.5 2A2.5 2.5 0 0 1 9.5 15M12 6v1.5M12 16.5V18" /></svg>
export const IconGamepad = (p: P) => <svg {...base(p)}><rect x="2" y="7" width="20" height="10" rx="4" /><path d="M7 10v4M5 12h4" /><circle cx="16" cy="11" r="0.6" /><circle cx="18" cy="13" r="0.6" /></svg>
export const IconShield = (p: P) => <svg {...base(p)}><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" /></svg>
export const IconMusic = (p: P) => <svg {...base(p)}><path d="M9 18V5l12-2v13" /><circle cx="6" cy="18" r="3" /><circle cx="18" cy="16" r="3" /></svg>
export const IconGlobe = (p: P) => <svg {...base(p)}><circle cx="12" cy="12" r="10" /><path d="M2 12h20M12 2a15 15 0 0 1 0 20M12 2a15 15 0 0 0 0 20" /></svg>
export const IconChat = (p: P) => <svg {...base(p)}><path d="M21 12a8 8 0 0 1-11.6 7.1L3 21l1.9-6.4A8 8 0 1 1 21 12Z" /></svg>
export const IconGithub = (p: P) => <svg {...base(p)}><path d="M9 19c-5 1.5-5-2.5-7-3m14 6v-3.9a3.4 3.4 0 0 0-.9-2.6c3.1-.3 6.4-1.5 6.4-7A5.4 5.4 0 0 0 20 4.8 5 5 0 0 0 19.9 1S18.7.7 16 2.5a13.4 13.4 0 0 0-7 0C6.3.7 5.1 1 5.1 1A5 5 0 0 0 5 4.8a5.4 5.4 0 0 0-1.5 3.7c0 5.5 3.3 6.7 6.4 7a3.4 3.4 0 0 0-.9 2.6V22" /></svg>
export const IconSearch = (p: P) => <svg {...base(p)}><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></svg>
export const IconServer = (p: P) => <svg {...base(p)}><rect x="3" y="4" width="18" height="7" rx="2" /><rect x="3" y="13" width="18" height="7" rx="2" /><path d="M7 7.5h.01M7 16.5h.01" /></svg>
export const IconLink = (p: P) => <svg {...base(p)}><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" /></svg>
export const IconRefresh = (p: P) => <svg {...base(p)}><path d="M20 11a8 8 0 0 0-14-4L3 10M4 13a8 8 0 0 0 14 4l3-3M3 5v5h5M21 19v-5h-5" /></svg>
export const IconSettings = (p: P) => <svg {...base(p)}><path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h9M17 18h3" /><circle cx="15" cy="6" r="2" /><circle cx="9" cy="12" r="2" /><circle cx="15" cy="18" r="2" /></svg>
export const IconUsers = (p: P) => <svg {...base(p)}><circle cx="9" cy="8" r="4" /><path d="M2 21a7 7 0 0 1 14 0M16 4.3a4 4 0 0 1 0 7.4M18.5 14.6A7 7 0 0 1 22 21" /></svg>
export const IconInfo = (p: P) => <svg {...base(p)}><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></svg>
export const IconLog = (p: P) => <svg {...base(p)}><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9ZM14 3v6h6M8 13h8M8 17h5" /></svg>
export const IconUserPlus = (p: P) => <svg {...base(p)}><circle cx="9" cy="8" r="4" /><path d="M2 21a7 7 0 0 1 14 0M19 8v6M16 11h6" /></svg>
export const IconStar = (p: P) => <svg {...base(p)}><path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3l-5.6 2.9 1.1-6.2L3 9.6l6.2-.9Z" /></svg>
export const IconEmbed = (p: P) => <svg {...base(p)}><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M7 8v8M11 9h6M11 13h4" /></svg>

export const IconPointer = (p: P) => <svg {...base(p)}><path d="m5 4 6.5 16 2.3-6.7L20.5 11Z" /></svg>
export const IconGift = (p: P) => <svg {...base(p)}><rect x="3" y="8" width="18" height="5" rx="1" /><path d="M5 13v8h14v-8M12 8v13M12 8C9 8 7 7 7 5a2 2 0 0 1 4-.5L12 8l1-3.5A2 2 0 0 1 17 5c0 2-2 3-5 3" /></svg>
export const IconLevel = (p: P) => <svg {...base(p)}><path d="M4 20v-5M10 20v-9M16 20V8M21 4l-3-1-3 3" /></svg>
export const IconTrash = (p: P) => <svg {...base(p)}><path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 11v6M14 11v6" /></svg>
export const IconBan = (p: P) => <svg {...base(p)}><circle cx="12" cy="12" r="9" /><path d="m5.6 5.6 12.8 12.8" /></svg>
export const IconClock = (p: P) => <svg {...base(p)}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
export const IconVariable = (p: P) => <svg {...base(p)}><path d="M8 4c-3 0-3 2-3 4s0 4-2 4c2 0 2 2 2 4s0 4 3 4M16 4c3 0 3 2 3 4s0 4 2 4c-2 0-2 2-2 4s0 4-3 4M10 10l4 4M14 10l-4 4" /></svg>
export const IconTag = (p: P) => <svg {...base(p)}><path d="M3 12V4a1 1 0 0 1 1-1h8l9 9-9 9Z" /><path d="M8 8h.01" /></svg>
export const IconForm = (p: P) => <svg {...base(p)}><rect x="5" y="4" width="14" height="17" rx="2" /><path d="M9 4V3h6v1M9 10l1 1 2-2M9 16l1 1 2-2M14 10h2M14 16h2" /></svg>
export const IconInbox = (p: P) => <svg {...base(p)}><path d="M3 13h5l2 3h4l2-3h5M3 13l3-8h12l3 8v6H3Z" /></svg>
export const IconTicket = (p: P) => <svg {...base(p)}><path d="M3 9V6h18v3a3 3 0 0 0 0 6v3H3v-3a3 3 0 0 0 0-6ZM14 6v3M14 11v2M14 15v3" /></svg>

/** Icons the command registry can name for a category. */
const BY_NAME: Record<string, (p: P) => React.JSX.Element> = {
  terminal: IconTerminal,
  bot: IconBot,
  wrench: IconWrench,
  image: IconImage,
  spark: IconSpark,
  coin: IconCoin,
  gamepad: IconGamepad,
  shield: IconShield,
  music: IconMusic,
  globe: IconGlobe,
  chat: IconChat,
}

export function NamedIcon({ name, ...props }: P & { name: string }) {
  const Icon = BY_NAME[name] ?? IconTerminal
  return <Icon {...props} />
}
