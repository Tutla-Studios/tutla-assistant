import { connection } from 'next/server'
import { premiumUrl } from '@/lib/urls'
import { getCatalog, getCategories } from './commands/catalog'
import { CATEGORIES, CommandCategory } from '@/bot/commands/types'
import Home from './home'

/** The commands that show best what the bot can do, in this order. The rest is on /commands. */
const FEATURED = [
  'photoshop open', 'player play', 'game infinitecraft', 'ai', 'image', 'game infiniterps',
  'embed create', 'giveaway start', 'program', 'translate', 'convert', 'time',
]
/** Likewise for the categories. Others come after these. */
const FIRST = [CommandCategory.Music, CommandCategory.Image, CommandCategory.AI, CommandCategory.Games, CommandCategory.Server, CommandCategory.Economy].map((c) => CATEGORIES[c].label)

export default async function Page() {
  // Render per request so DISCORD_CLIENT_ID (only set at runtime, e.g. in Docker) is available.
  await connection()
  const catalog = getCatalog()
  const isPublic = catalog.filter((c) => !c.staff)
  const featured = FEATURED.flatMap((name) => isPublic.find((c) => c.name === name) ?? [])
  const rank = (label: string) => (FIRST.includes(label) ? FIRST.indexOf(label) : FIRST.length)
  return (
    <Home
      clientId={process.env.DISCORD_CLIENT_ID ?? ''}
      categories={getCategories(catalog).sort((a, b) => rank(a.label) - rank(b.label))}
      commandCount={isPublic.length}
      highlights={featured.map((c) => ({ cmd: c.example ?? `/${c.name}`, desc: c.explanation, premium: c.premium }))}
      premiumCommands={[...new Set(isPublic.filter((c) => c.premium).map((c) => c.name.split(' ')[0]))]}
      premiumUrl={premiumUrl()}
    />
  )
}
