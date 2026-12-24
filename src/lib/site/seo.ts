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

/** Search engines cut off titles and descriptions after about this many characters. */
export const MAX_TITLE = 60
export const MAX_DESCRIPTION = 160

/** Next replaces the openGraph of a layout as a whole, so every page gets all of it from here. */
export function pageMeta({ title, description, path, absolute = false, index = true, ownImage = false }: PageMeta): Metadata {
  const full = absolute ? title : `${title} · ${SITE_NAME}`
  if (process.env.NODE_ENV === 'development' && index && (full.length > MAX_TITLE || description.length > MAX_DESCRIPTION)) {
    console.warn(`SEO: the title (${full.length}) or description (${description.length}) of ${path} is longer than ${MAX_TITLE} or ${MAX_DESCRIPTION} characters, so search results cut it off.`)
  }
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

type Link = [name: string, path: string]

/** The things every page points to by their @id. The homepage describes them in full. */
export const ids = {
  organization: 'https://tutla.net/#organization',
  website: () => `${siteUrl()}/#website`,
  app: () => `${siteUrl()}/#app`,
}

/** A path on this site, or an address somewhere else, like a guide on the blog. */
const url = (path: string) => (/^https?:/.test(path) ? path : `${siteUrl()}${path === '/' ? '' : path}`)

interface PageData {
  /** The trail of links above the page, after Home. The last one is the page itself. */
  trail: Link[]
  description: string
  /** Lists the pages that this one links to, like every feature or command. */
  list?: Link[]
  faq?: { question: string; answer: string }[]
}

/** Structured data for a page: what it is, where it is on the site, and what is on it. */
export function pageData({ trail, description, list, faq }: PageData) {
  const [name, path] = trail[trail.length - 1]
  const page = `${url(path)}#webpage`
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebPage', '@id': page, url: url(path), name, description, inLanguage: 'en',
        isPartOf: { '@id': ids.website() }, about: { '@id': ids.app() }, breadcrumb: { '@id': `${url(path)}#breadcrumbs` },
        ...(list ? { mainEntity: { '@id': `${url(path)}#list` } } : {}),
      },
      {
        '@type': 'BreadcrumbList', '@id': `${url(path)}#breadcrumbs`,
        itemListElement: [['Home', '/'], ...trail].map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, item: url(path) })),
      },
      ...(list ? [{
        '@type': 'ItemList', '@id': `${url(path)}#list`, numberOfItems: list.length,
        itemListElement: list.map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, url: url(path) })),
      }] : []),
      // Google shows these as rich results only for some sites, but other search engines and AI answers use them.
      ...(faq?.length ? [{
        '@type': 'FAQPage', '@id': `${url(path)}#faq`, isPartOf: { '@id': page },
        mainEntity: faq.map((q) => ({ '@type': 'Question', name: q.question, acceptedAnswer: { '@type': 'Answer', text: q.answer } })),
      }] : []),
    ],
  }
}
