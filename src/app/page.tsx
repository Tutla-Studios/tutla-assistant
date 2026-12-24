import { cookies } from 'next/headers'
import { connection } from 'next/server'
import { getGuides } from '@/lib/site/guides'
import { ids, pageMeta, SITE_NAME } from '@/lib/site/seo'
import { premiumUrl, siteUrl } from '@/lib/site/urls'
import { getCatalog, getCategories } from '@/website/commands/catalog'
import { CATEGORIES, CommandCategory } from '@/bot/command'
import { FAQ } from '@/website/home/faq'
import Home from '@/website/home/home'
import { COOKIE } from '@/website/intro/cookie'
import { JsonLd } from '@/website/shared/json-ld'
import { DISCORD, GITHUB } from '@/website/shared/links'

/** The commands that show best what the bot can do, in this order. The rest is on /commands. */
const FEATURED = [
  'studio open', 'player play', 'game infinitecraft', 'ai', 'image', 'game infiniterps',
  'embed create', 'giveaway start', 'program', 'translate', 'convert', 'time',
]
/** Likewise for the categories. Others come after these. */
const FIRST = [CommandCategory.Music, CommandCategory.Image, CommandCategory.AI, CommandCategory.Games, CommandCategory.Server, CommandCategory.Economy].map((c) => CATEGORIES[c].label)

const DESCRIPTION = 'A free, open source Discord bot for your server: tickets, applications, levels, moderation, giveaways and image editing. Set it up on a web dashboard.'

export const metadata = pageMeta({ title: 'Tutla Assistant: Free Discord Bot for Tickets, Levels & More', description: DESCRIPTION, path: '/', absolute: true, ownImage: true })

const structuredData = () => ({
  '@context': 'https://schema.org',
  '@graph': [
    { '@type': 'Organization', '@id': ids.organization, name: 'Tutla', url: 'https://tutla.net', sameAs: [DISCORD, 'https://github.com/Tutla-Studios'] },
    { '@type': 'WebSite', '@id': ids.website(), name: SITE_NAME, url: siteUrl(), inLanguage: 'en', publisher: { '@id': ids.organization } },
    { '@type': 'WebPage', '@id': `${siteUrl()}/#webpage`, url: siteUrl(), name: SITE_NAME, description: DESCRIPTION, isPartOf: { '@id': ids.website() }, about: { '@id': ids.app() } },
    {
      '@type': 'SoftwareApplication', '@id': ids.app(), name: SITE_NAME, url: siteUrl(), description: DESCRIPTION,
      applicationCategory: 'CommunicationApplication', operatingSystem: 'Discord', image: `${siteUrl()}/opengraph-image`, sameAs: GITHUB,
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' }, author: { '@id': ids.organization },
    },
    {
      '@type': 'FAQPage', '@id': `${siteUrl()}/#faq`, isPartOf: { '@id': `${siteUrl()}/#webpage` },
      mainEntity: FAQ.map((q) => ({ '@type': 'Question', name: q.title, acceptedAnswer: { '@type': 'Answer', text: q.content } })),
    },
  ],
})

export default async function Page() {
  // Render per request so DISCORD_CLIENT_ID (only set at runtime, e.g. in Docker) is available.
  await connection()
  const catalog = getCatalog()
  const isPublic = catalog.filter((c) => !c.staff)
  const featured = FEATURED.flatMap((name) => isPublic.find((c) => c.name === name) ?? [])
  const rank = (label: string) => (FIRST.includes(label) ? FIRST.indexOf(label) : FIRST.length)
  const guides = await getGuides()
  return (
    <>
      <JsonLd data={structuredData()} />
      <Home
        intro={!(await cookies()).has(COOKIE)}
        clientId={process.env.DISCORD_CLIENT_ID ?? ''}
        categories={getCategories(catalog).sort((a, b) => rank(a.label) - rank(b.label))}
        commandCount={isPublic.length}
        highlights={featured.map((c) => ({ cmd: c.example ?? `/${c.name}`, desc: c.explanation, premium: c.premium }))}
        premiumCommands={[...new Set(isPublic.filter((c) => c.premium).map((c) => c.name.split(' ')[0]))]}
        premiumUrl={premiumUrl()}
        guides={guides.slice(0, 3)}
      />
    </>
  )
}
