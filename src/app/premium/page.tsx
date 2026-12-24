// Server only. Like the catalog, the bot's commands have to start the import cycle.
import '@/bot/commands'
import { connection } from 'next/server'
import { Button } from '@tutla/design'
import { PREMIUM_DAILY_COINS, PREMIUM_DAILY_XP } from '@/systems/economy/commands/daily'
import { OPS } from '@/systems/studio/ops'
import { pageData, pageMeta } from '@/lib/site/seo'
import { shopUrl } from '@/lib/site/urls'
import { getCatalog, getCommandPages } from '@/website/commands/catalog'
import { Block, Card, grid, PageTitle } from '@/website/shared/content'
import { JsonLd } from '@/website/shared/json-ld'
import { Shell } from '@/website/shared/shell'

const DESCRIPTION = 'What Tutla Premium unlocks in Tutla Assistant: premium commands, the music player, image studio tools, regex filters and bigger daily rewards.'

export const metadata = pageMeta({ title: 'Tutla Premium for Discord', description: DESCRIPTION, path: '/premium', ownImage: true })

export default async function Page() {
  // The shop address is read at runtime.
  await connection()

  // Everything below comes from the bot itself, so this page lists what Premium really does.
  const catalog = getCatalog()
  const pages = getCommandPages(catalog)
  const premiumPages = pages.filter((p) => p.premium)
  const fullyPremium = new Set(premiumPages.map((p) => p.name))
  const premiumOptions = catalog.filter((c) => c.premium && !c.staff && !fullyPremium.has(c.name.split(' ')[0]))
  const premiumTools = OPS.filter((o) => o.premium)
  const shop = shopUrl()

  return (
    <Shell>
      <JsonLd data={pageData({ trail: [['Premium', '/premium']], description: DESCRIPTION })} />
      <PageTitle intro="Tutla Premium unlocks the music player, extra commands, more image studio tools and more in Tutla Assistant. It comes with Tutla Assistant Premium, and with every Tutla plan.">
        Tutla Premium
      </PageTitle>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
        <Button href={shop}>Get Premium in the Tutla Shop</Button>
        <Button variant="ghost" href="/connect" magnetic={false}>Connect your Discord account</Button>
      </div>

      <Block title="How to get it">
        <div style={grid(260)}>
          <Card title="1. Buy it">
            Get Tutla Assistant Premium, or Tutla Plus or Pro, in the Tutla Shop with your Tutla account. You can pay with crypto.
          </Card>
          <Card title="2. Connect Discord">Run /connect in Discord, or connect your Discord account on this site, so the bot knows the account is yours.</Card>
          <Card title="3. Use it everywhere">Premium works for you in every server that has Tutla Assistant, and on the dashboard.</Card>
        </div>
      </Block>

      {premiumPages.length > 0 && (
        <Block title={`Premium commands (${premiumPages.length})`}>
          <div style={grid(260)}>
            {premiumPages.map((p) => (
              <Card key={p.name} title={`/${p.name}`} href={`/commands/${p.name}`}>{p.description}</Card>
            ))}
          </div>
        </Block>
      )}

      {premiumOptions.length > 0 && (
        <Block title="Premium parts of other commands">
          <div style={grid(260)}>
            {premiumOptions.map((c) => (
              <Card key={c.name} title={`/${c.name}`} href={`/commands/${c.name.split(' ')[0]}`}>{c.explanation}</Card>
            ))}
          </div>
        </Block>
      )}

      {premiumTools.length > 0 && (
        <Block title={`Image studio tools (${premiumTools.length})`}>
          <div style={grid(260)}>
            {premiumTools.map((o) => (
              <Card key={o.name} title={o.label} href="/features/image-studio">{o.description}</Card>
            ))}
          </div>
        </Block>
      )}

      <Block title="More with Premium">
        <div style={grid(260)}>
          <Card title="Regex filters" href="/features/moderation">Match messages with regular expressions in auto delete and auto ban rules.</Card>
          <Card title="Bigger /daily">Every /daily gives {PREMIUM_DAILY_XP.toLocaleString('en-US')} more XP and {PREMIUM_DAILY_COINS.toLocaleString('en-US')} more coins.</Card>
          <Card title="YouTube downloads">Download the video or the audio from the results of /youtube.</Card>
        </div>
      </Block>

      <Block title="Ready?">
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
          <Button href={shop}>Go to the Tutla Shop</Button>
          <Button variant="ghost" href="/commands" magnetic={false}>See every command</Button>
        </div>
      </Block>
    </Shell>
  )
}
