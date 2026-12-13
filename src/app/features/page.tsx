import { connection } from 'next/server'
import { breadcrumbs, pageMeta } from '@/lib/seo'
import { AddButtons, Card, grid, PageTitle } from '../content'
import { JsonLd } from '../json-ld'
import { Shell } from '../shell'
import { CONTENT } from './content'
import { FEATURES } from './list'

export const metadata = pageMeta({
  title: 'Discord Bot Features',
  description: 'What Tutla Assistant can do in your Discord server: tickets, applications, levels, moderation, reaction roles, giveaways, embeds, images and music.',
  path: '/features',
})

export default async function Page() {
  // The invite links need DISCORD_CLIENT_ID, which isn't there yet during the build.
  await connection()
  return (
    <Shell>
      <JsonLd data={breadcrumbs(['Features', '/features'])} />
      <PageTitle intro="One bot for your whole server. Set it up on the web, and use it in Discord.">Features</PageTitle>
      <AddButtons />
      <div style={{ ...grid(290), marginTop: 32 }}>
        {FEATURES.map((f) => <Card key={f.slug} title={f.title} href={`/features/${f.slug}`}>{CONTENT[f.slug].intro}</Card>)}
      </div>
    </Shell>
  )
}
