import type { Metadata } from 'next'
import { connection } from 'next/server'
import { Button, EmptyState } from '@tutla/design'
import { getGuides } from '@/lib/site/guides'
import { pageData, pageMeta } from '@/lib/site/seo'
import { GuideCards, PageTitle } from '@/website/shared/content'
import { JsonLd } from '@/website/shared/json-ld'
import { Shell } from '@/website/shared/shell'

const DESCRIPTION = 'Step by step guides for your Discord server and Tutla Assistant: tickets, applications, levels, roles, moderation and more.'

export async function generateMetadata(): Promise<Metadata> {
  await connection()
  return pageMeta({
    title: 'Discord Server Guides',
    description: DESCRIPTION,
    path: '/guides',
    index: (await getGuides()).length > 0,
  })
}

/** The guides themselves are on the blog of tutla.net. */
export default async function Page() {
  await connection()
  const guides = await getGuides()
  return (
    <Shell>
      <JsonLd data={pageData({ trail: [['Guides', '/guides']], description: DESCRIPTION, list: guides.map((g) => [g.title, g.url]) })} />
      <PageTitle intro="Step by step help for your server, on the Tutla blog.">Guides</PageTitle>
      {guides.length > 0
        ? <GuideCards guides={guides} />
        : <EmptyState action={<Button size="sm" href="/features" magnetic={false}>See the features</Button>}>There are no guides yet. Every feature has its setup steps on its own page.</EmptyState>}
    </Shell>
  )
}
