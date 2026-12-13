/** What search engines and link previews get to know about a page. */
import type { Metadata } from 'next'
import { siteUrl } from './urls'

export const SITE_NAME = 'Tutla Assistant'

/** For pages that are only useful to somebody who is signed in. */
export const NOINDEX: Metadata['robots'] = { index: false, follow: true }

interface PageMeta {
  title: string
  description: string
  /** Without the query string, so every filter of a page counts as the same page. */
  path: string
  /** Use the title as it is, without the name of the site after it. */
  absolute?: boolean
  index?: boolean
  /** The page has an opengraph-image file of its own. */
  ownImage?: boolean
}

/** Next replaces the openGraph of a layout as a whole, so every page gets all of it from here. */
export function pageMeta({ title, description, path, absolute = false, index = true, ownImage = false }: PageMeta): Metadata {
  return {
    title: absolute ? { absolute: title } : title,
    description,
    alternates: { canonical: path },
    ...(index ? {} : { robots: NOINDEX }),
    openGraph: {
      title, description, url: path, siteName: SITE_NAME, type: 'website', locale: 'en_US',
      ...(ownImage ? {} : { images: [{ url: '/opengraph-image', width: 1200, height: 630, alt: SITE_NAME }] }),
    },
    twitter: { card: 'summary_large_image', title, description },
  }
}

/** Structured data for the trail of links above a page. The last one is the page itself. */
export const breadcrumbs = (...trail: [name: string, path: string][]) => ({
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: [['Home', '/'], ...trail].map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, item: `${siteUrl()}${path}` })),
})
