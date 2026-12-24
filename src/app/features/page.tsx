import { connection } from 'next/server'
import { pageData, pageMeta } from '@/lib/site/seo'
import { AddButtons, Card, grid, PageTitle } from '@/website/shared/content'
import { JsonLd } from '@/website/shared/json-ld'
import { Shell } from '@/website/shared/shell'
import { CONTENT } from '@/website/features/content'
import { FEATURES } from '@/website/features/list'

const DESCRIPTION = 'What Tutla Assistant can do in your Discord server: tickets, applications, levels, moderation, reaction roles, giveaways, embeds, images and music.'

export const metadata = pageMeta({ title: 'Discord Bot Features', description: DESCRIPTION, path: '/features', ownImage: true })

export default async function Page() {
  // The invite links need DISCORD_CLIENT_ID, which isn't there yet during the build.
  await connection()
  return (
    <Shell>
      <JsonLd data={pageData({ trail: [['Features', '/features']], description: DESCRIPTION, list: FEATURES.map((f) => [f.title, `/features/${f.slug}`]) })} />
      <PageTitle intro="One bot for your whole server. Set it up on the web, and use it in Discord.">Features</PageTitle>
      <AddButtons />
      <div style={{ ...grid(290), marginTop: 32 }}>
        {FEATURES.map((f) => <Card key={f.slug} title={f.name} href={`/features/${f.slug}`}>{CONTENT[f.slug].intro}</Card>)}
      </div>
    </Shell>
  )
}
