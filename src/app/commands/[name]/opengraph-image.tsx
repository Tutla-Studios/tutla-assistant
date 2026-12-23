import { notFound } from 'next/navigation'
import { ogImage, OG_SIZE } from '@/website/shared/og'
import { getCommandPages } from '@/website/commands/catalog'

export const alt = 'A command of Tutla Assistant'
export const size = OG_SIZE
export const contentType = 'image/png'

export default async function Image({ params }: { params: Promise<{ name: string }> }) {
  const { name } = await params
  const command = getCommandPages().find((c) => c.name === name) ?? notFound()
  return ogImage(`/${command.name}`, command.description)
}
