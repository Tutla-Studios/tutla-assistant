import { ogImage, OG_SIZE } from '@/website/shared/og'

export const alt = 'Tutla Assistant, a free Discord bot'
export const size = OG_SIZE
export const contentType = 'image/png'

export default function Image() {
  return ogImage('Tutla Assistant', 'A free Discord bot: tickets, applications, levels, moderation, giveaways, image editing, music and more.')
}
