import type { Metadata } from 'next'
import { connection } from 'next/server'
import { notFound } from 'next/navigation'
import { Breadcrumbs, Code } from '@tutla/design'
import { pageData, pageMeta } from '@/lib/site/seo'
import { AddButtons, Block, Card, grid, PageTitle } from '@/website/shared/content'
import { CONTENT, featureOf } from '@/website/features/content'
import { FEATURES } from '@/website/features/list'
import { JsonLd } from '@/website/shared/json-ld'
import { Shell, text } from '@/website/shared/shell'
import { getCommandPages } from '@/website/commands/catalog'
import CommandCard from '@/website/commands/command-card'

const find = async (params: PageProps<'/commands/[name]'>['params']) => {
  const { name } = await params
  return getCommandPages().find((c) => c.name === name) ?? notFound()
}

const sentence = (t: string) => (/[.!?]$/.test(t) ? t : `${t}.`)

export async function generateMetadata({ params }: PageProps<'/commands/[name]'>): Promise<Metadata> {
  const { name, description, index, premium, entries } = await find(params)
  const more = entries.length > 1 ? `All ${entries.length} subcommands, with their options.` : 'Usage, options and where it works.'
  const part = `Part of Tutla Assistant, a${premium ? '' : ' free'} Discord bot.`
  // Search results cut off what is longer.
  const fits = [more, part].reduce((all, next) => (all.length + next.length < 160 ? `${all} ${next}` : all), sentence(description))
  return pageMeta({
    title: `/${name} Discord Command`,
    description: fits,
    path: `/commands/${name}`,
    index,
    ownImage: true,
  })
}

export default async function Page({ params }: PageProps<'/commands/[name]'>) {
  // The invite links need DISCORD_CLIENT_ID, which isn't there yet during the build.
  await connection()
  const command = await find(params)
  const { name, category, description, entries } = command
  const examples = entries.flatMap((e) => (e.example && e.example !== `/${e.name}` ? e.example : []))
  const slug = featureOf(name)
  const feature = FEATURES.find((f) => f.slug === slug)
  const related = getCommandPages().filter((c) => c.category === category && c.name !== name).slice(0, 6)

  return (
    <Shell>
      <JsonLd data={pageData({ trail: [['Commands', '/commands'], [`/${name}`, `/commands/${name}`]], description: sentence(description) })} />
      <Breadcrumbs items={[{ label: 'Home', href: '/' }, { label: 'Commands', href: '/commands' }, { label: `/${name}` }]} style={{ marginBottom: 20 }} />
      <PageTitle intro={sentence(description)}>/{name}</PageTitle>
      <AddButtons />

      {examples.length > 0 && (
        <Block title={examples.length > 1 ? 'Examples' : 'Example'}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>{examples.map((e) => <Code key={e} style={{ whiteSpace: 'normal', overflowWrap: 'anywhere' }}>{e}</Code>)}</div>
        </Block>
      )}

      <Block title={entries.length > 1 ? `${entries.length} subcommands` : 'Usage'}>
        <p style={{ ...text, marginBottom: 16 }}>
          <span style={{ color: 'var(--text-gold-soft)' }}>&lt;option&gt;</span> is required and [option] is optional.
        </p>
        <div style={{ ...grid(400), alignItems: 'start' }}>{entries.map((c) => <CommandCard key={c.name} c={c} open={entries.length === 1} />)}</div>
      </Block>

      {feature && (
        <Block title="Part of">
          <div style={grid(400)}><Card title={feature.name} href={`/features/${feature.slug}`}>{CONTENT[feature.slug].intro}</Card></div>
        </Block>
      )}

      {related.length > 0 && (
        <Block title={`More in ${category}`}>
          <div style={grid(290)}>{related.map((c) => <Card key={c.name} title={`/${c.name}`} href={`/commands/${c.name}`}>{c.description}</Card>)}</div>
        </Block>
      )}
    </Shell>
  )
}
