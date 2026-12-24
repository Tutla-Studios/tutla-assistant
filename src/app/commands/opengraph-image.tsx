import { ogImage, OG_SIZE } from '@/website/shared/og'
import { getCommandPages } from '@/website/commands/catalog'

export const alt = 'The commands of Tutla Assistant'
export const size = OG_SIZE
export const contentType = 'image/png'

export default function Image() {
  return ogImage('Commands', `All ${getCommandPages().length} slash commands of Tutla Assistant, with their options and examples.`)
}
