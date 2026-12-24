import { pageData, pageMeta } from '@/lib/site/seo'
import { getCatalog, getCommandPages } from '@/website/commands/catalog'
import CommandList from '@/website/commands/command-list'
import { JsonLd } from '@/website/shared/json-ld'

const DESCRIPTION = 'Every slash command of Tutla Assistant: moderation, levels, giveaways, image editing, games, AI and tools. Search them and see how each one works.'

export const metadata = pageMeta({ title: 'Discord Bot Commands', description: DESCRIPTION, path: '/commands', ownImage: true })

export default async function Page({ searchParams }: PageProps<'/commands'>) {
  // Reading searchParams also makes this render per request, so DISCORD_CLIENT_ID is available.
  const params = await searchParams
  const get = (key: string) => {
    const value = params[key]
    return typeof value === 'string' ? value : ''
  }
  const catalog = getCatalog()
  const list = getCommandPages(catalog).filter((c) => c.index).map((c): [string, string] => [`/${c.name}`, `/commands/${c.name}`])
  return (
    <>
      <JsonLd data={pageData({ trail: [['Commands', '/commands']], description: DESCRIPTION, list })} />
      <CommandList
        commands={catalog}
        clientId={process.env.DISCORD_CLIENT_ID ?? ''}
        initial={{ q: get('q'), category: get('category'), access: get('access'), where: get('where') }}
      />
    </>
  )
}
