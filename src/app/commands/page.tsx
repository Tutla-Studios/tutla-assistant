import { pageMeta } from '@/lib/site/seo'
import { getCatalog } from '@/website/commands/catalog'
import CommandList from '@/website/commands/command-list'

export const metadata = pageMeta({
  title: 'Discord Bot Commands',
  description: 'Every slash command of Tutla Assistant: moderation, levels, giveaways, image editing, games, AI and tools. Search them and see how each one works.',
  path: '/commands',
})

export default async function Page({ searchParams }: PageProps<'/commands'>) {
  // Reading searchParams also makes this render per request, so DISCORD_CLIENT_ID is available.
  const params = await searchParams
  const get = (key: string) => {
    const value = params[key]
    return typeof value === 'string' ? value : ''
  }
  return (
    <CommandList
      commands={getCatalog()}
      clientId={process.env.DISCORD_CLIENT_ID ?? ''}
      initial={{ q: get('q'), category: get('category'), access: get('access'), where: get('where') }}
    />
  )
}
