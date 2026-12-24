import { ogImage, OG_SIZE } from '@/website/shared/og'

export const alt = 'Tutla Premium for Tutla Assistant'
export const size = OG_SIZE
export const contentType = 'image/png'

export default function Image() {
  return ogImage('Tutla Premium', 'The music player, premium commands, more image studio tools, regex filters and bigger daily rewards.')
}
