import { notFound } from 'next/navigation'
import { ogImage, OG_SIZE } from '@/website/shared/og'
import { CONTENT } from '@/website/features/content'
import { FEATURES } from '@/website/features/list'

export const alt = 'A feature of Tutla Assistant'
export const size = OG_SIZE
export const contentType = 'image/png'

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const feature = FEATURES.find((f) => f.slug === slug) ?? notFound()
  return ogImage(feature.title, CONTENT[feature.slug].intro)
}
