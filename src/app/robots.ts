import type { MetadataRoute } from 'next'
import { siteUrl } from '@/lib/site/urls'

// The address of the site is only known at runtime, not while the Docker image builds.
export const dynamic = 'force-dynamic'

/** Pages that shouldn't be found have `noindex` instead: a search engine has to open a page to see that. */
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: '*', allow: '/', disallow: '/api/' }, sitemap: `${siteUrl()}/sitemap.xml` }
}
