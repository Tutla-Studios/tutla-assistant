import { useId, type SVGProps } from 'react'

export const DARK = '#22170f'
export const LIGHT = '#f4efe0'

/** The two light blocks, on a dark square of 512. */
export const blocks = { top: 'M296 0H512V270H296Z', bottom: 'M0 270H208V512H0Z' }

const eye = { cy: 160, r: 31 }
const smile = { d: 'M68.9 348.9A190 80 0 0 0 443.1 348.9', fill: 'none', strokeWidth: 42, strokeLinecap: 'round' } as const

/** The colours of the square (`dark`) and the blocks (`top` and `bottom`), with `id` before their names. */
export function LogoGradients({ id }: { id: string }) {
  const tan = <><stop stopColor="#e7ddc1" /><stop offset="1" stopColor="#cdb17f" /></>
  return (
    <defs>
      <linearGradient id={`${id}dark`} x2="1" y2="1"><stop stopColor="#332217" /><stop offset="1" stopColor="#140e09" /></linearGradient>
      <linearGradient id={`${id}top`} gradientUnits="userSpaceOnUse" x1="296" y1="0" x2="512" y2="270">{tan}</linearGradient>
      <linearGradient id={`${id}bottom`} gradientUnits="userSpaceOnUse" x1="0" y1="270" x2="208" y2="512">{tan}</linearGradient>
    </defs>
  )
}

/** The logo, drawn the same as icon.svg. With `blink`, it blinks every few seconds. */
export function Logo({ size = 48, blink = false, ...props }: { size?: number | string; blink?: boolean } & SVGProps<SVGSVGElement>) {
  // Each logo on a page needs its own gradients.
  const id = useId()
  return (
    <svg width={size} height={size} viewBox="0 0 512 512" role="img" aria-label="Tutla Assistant" {...props}>
      <LogoGradients id={id} />
      <path fill={`url(#${id}dark)`} d="M0 0H512V512H0Z" />
      <path {...smile} stroke={LIGHT} />
      <path fill={`url(#${id}top)`} d={blocks.top} />
      {/* An inner svg cuts off what is outside of it, so the dark half of the smile ends with the block. */}
      <svg width="208" height="512">
        <path fill={`url(#${id}bottom)`} d={blocks.bottom} />
        <path {...smile} stroke={DARK} />
      </svg>
      <g className={blink ? 'logo-blink' : undefined}>
        <circle {...eye} cx="168" fill={LIGHT} />
        <circle {...eye} cx="344" fill={DARK} />
      </g>
    </svg>
  )
}
