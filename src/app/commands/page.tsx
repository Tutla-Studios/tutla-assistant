import type { Metadata } from 'next'
import { getCatalog } from './catalog'
import CommandList from './command-list'

export const metadata: Metadata = {
  title: 'Commands · Tutla Assistant',
  description: 'Every Tutla Assistant command, with usage and an explanation. Search and filter to find the one you need.',
}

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
