import { ogImage, OG_SIZE } from '@/website/shared/og'

export const alt = 'The features of Tutla Assistant'
export const size = OG_SIZE
export const contentType = 'image/png'

export default function Image() {
  return ogImage('Features', 'Tickets, applications, levels, moderation, reaction roles, giveaways, embeds, an image editor and music for your Discord server.')
}
