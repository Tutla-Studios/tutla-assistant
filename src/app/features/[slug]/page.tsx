import type { ComponentType } from 'react'
import type { Metadata } from 'next'
import { connection } from 'next/server'
import { notFound } from 'next/navigation'
import { Breadcrumbs, Panel } from '@tutla/design'
import { getGuides } from '@/lib/site/guides'
import { pageData, pageMeta } from '@/lib/site/seo'
import { premiumUrl } from '@/lib/site/urls'
import { getCommandPages } from '@/website/commands/catalog'
import { AddButtons, Block, Card, grid, GuideCards, PageTitle } from '@/website/shared/content'
import { ChatScene, EmbedScene, FormScene, LevelScene, MusicScene, StaffScene, StudioScene, TicketScene, WarnScene } from '@/website/home/previews'
import { JsonLd } from '@/website/shared/json-ld'
import { PauseButton } from '@/website/live/page-cursors'
import '@/website/live/live.css'
import { Shell, text } from '@/website/shared/shell'
import { CONTENT } from '@/website/features/content'
import { FEATURES, type FeatureSlug } from '@/website/features/list'

const SCENES: Partial<Record<FeatureSlug, ComponentType>> = {
  tickets: TicketScene, applications: FormScene, levels: LevelScene, giveaways: ChatScene, embeds: EmbedScene, 'image-studio': StudioScene, music: MusicScene,
  'staff-management': StaffScene, moderation: WarnScene,
}

const find = async (params: PageProps<'/features/[slug]'>['params']) => {
  const { slug } = await params
  return FEATURES.find((f) => f.slug === slug) ?? notFound()
}

export async function generateMetadata({ params }: PageProps<'/features/[slug]'>): Promise<Metadata> {
  const { slug, title } = await find(params)
  return pageMeta({ title, description: CONTENT[slug].description, path: `/features/${slug}`, ownImage: true })
}

export default async function Page({ params }: PageProps<'/features/[slug]'>) {
  // The invite links need DISCORD_CLIENT_ID, which isn't there yet during the build.
  await connection()
  const { slug, name, title } = await find(params)
  const { description, intro, points, steps, cost, faq, commands, related } = CONTENT[slug]
  const Scene = SCENES[slug]
  const own = getCommandPages().filter((c) => commands.includes(c.name))
  const guides = (await getGuides()).filter((g) => g.tags.includes(slug))

  return (
    <Shell>
      <JsonLd data={pageData({ trail: [['Features', '/features'], [title, `/features/${slug}`]], description, faq })} />
      <Breadcrumbs items={[{ label: 'Home', href: '/' }, { label: 'Features', href: '/features' }, { label: name }]} style={{ marginBottom: 20 }} />
      <div style={Scene && { display: 'grid', gap: 32, alignItems: 'center', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 400px), 1fr))' }}>
        <div>
          <PageTitle intro={intro}>{title}</PageTitle>
          <AddButtons />
        </div>
        {Scene && <Scene />}
      </div>

      <Block title="What you get">
        <div style={grid(290)}>{points.map((p) => <Card key={p.title} title={p.title}>{p.text}</Card>)}</div>
      </Block>

      <Block title="How to set it up">
        <Panel>
          <ol style={{ ...text, listStyle: 'decimal', paddingLeft: 24, display: 'grid', gap: 10 }}>
            {steps.map((step) => <li key={step}>{step}</li>)}
          </ol>
        </Panel>
      </Block>

      <Block title="What it costs">
        <p style={{ ...text, maxWidth: '72ch' }}>
          {cost} {cost.includes('Premium') && <a href={premiumUrl()} style={{ color: 'var(--text-gold-soft)' }}>About Tutla Premium</a>}
        </p>
      </Block>

      <Block title="Questions">
        <div style={grid(400)}>{faq.map((q) => <Card key={q.question} title={q.question}>{q.answer}</Card>)}</div>
      </Block>

      {own.length > 0 && (
        <Block title="Commands">
          <div style={grid(290)}>{own.map((c) => <Card key={c.name} title={`/${c.name}`} href={`/commands/${c.name}`}>{c.description}</Card>)}</div>
        </Block>
      )}

      {guides.length > 0 && <Block title="Guides"><GuideCards guides={guides} /></Block>}

      <Block title="More features">
        <div style={grid(290)}>
          {related.map((other) => <Card key={other} title={FEATURES.find((f) => f.slug === other)!.name} href={`/features/${other}`}>{CONTENT[other].intro}</Card>)}
        </div>
      </Block>
      {Scene && <PauseButton />}
    </Shell>
  )
}
