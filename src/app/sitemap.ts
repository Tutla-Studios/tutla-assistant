import type { MetadataRoute } from 'next'
import { getGuides } from '@/lib/site/guides'
import { siteUrl } from '@/lib/site/urls'
import { getCommandPages } from '@/website/commands/catalog'
import { FEATURES } from '@/website/features/list'

// The address of the site is only known at runtime, not while the Docker image builds.
export const dynamic = 'force-dynamic'

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const guides = await getGuides()
  const paths = [
    '',
    '/features',
    ...FEATURES.map((f) => `/features/${f.slug}`),
    '/commands',
    '/premium',
    ...getCommandPages().filter((c) => c.index).map((c) => `/commands/${c.name}`),
    // An empty page has nothing to find.
    ...(guides.length ? ['/guides'] : []),
  ]
  return paths.map((path) => ({ url: `${siteUrl()}${path}` }))
}
