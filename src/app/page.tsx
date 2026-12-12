import { connection } from 'next/server'
import { premiumUrl } from '@/lib/urls'
import { getCatalog, getCategories } from './commands/catalog'
import Home from './home'

export default async function Page() {
  // Render per request so DISCORD_CLIENT_ID (only set at runtime, e.g. in Docker) is available.
  await connection()
  const catalog = getCatalog()
  const isPublic = catalog.filter((c) => !c.staff)
  return (
    <Home
      clientId={process.env.DISCORD_CLIENT_ID ?? ''}
      categories={getCategories(catalog)}
      commandCount={isPublic.length}
      highlights={isPublic.filter((c) => c.example).map((c) => ({ cmd: c.example!, desc: c.explanation, premium: c.premium }))}
      premiumCommands={[...new Set(isPublic.filter((c) => c.premium).map((c) => c.name.split(' ')[0]))]}
      premiumUrl={premiumUrl()}
    />
  )
}
