// A summary of the site for AI assistants and the search engines that use them: https://llmstxt.org
// Like the catalog, the bot's commands have to start the import cycle.
import '@/bot/commands'
import { getGuides } from '@/lib/site/guides'
import { premiumUrl, siteUrl } from '@/lib/site/urls'
import { getCommandPages } from '@/website/commands/catalog'
import { CONTENT } from '@/website/features/content'
import { FEATURES } from '@/website/features/list'
import { GITHUB } from '@/website/shared/links'

// The address of the site is only known at runtime, not while the Docker image builds.
export const dynamic = 'force-dynamic'

const line = (title: string, url: string, text: string) => `- [${title}](${url}): ${text}`

export async function GET() {
  const site = siteUrl()
  const commands = getCommandPages().filter((c) => c.index)
  const guides = await getGuides()
  const text = [
    '# Tutla Assistant',
    '',
    '> A free, open source Discord bot for servers and for people: tickets, applications, levels, moderation, reaction roles, giveaways, an embed builder, an image editor, music, AI, games and tools. Server features are set up on a web dashboard on this site. Some commands and the music player need Tutla Premium.',
    '',
    `Add it to a server or to your own Discord account from ${site}. The source code is on GitHub: ${GITHUB}`,
    '',
    '## Features',
    '',
    ...FEATURES.map((f) => line(f.title, `${site}/features/${f.slug}`, CONTENT[f.slug].description)),
    '',
    '## Commands',
    '',
    line('Every command', `${site}/commands`, 'All slash commands, with search and filters.'),
    ...commands.map((c) => line(`/${c.name}`, `${site}/commands/${c.name}`, c.description)),
    '',
    ...(guides.length ? ['## Guides', '', ...guides.map((g) => line(g.title, g.url, g.summary || g.title)), ''] : []),
    '## Optional',
    '',
    line('Tutla Premium', premiumUrl(), 'What Premium unlocks and how to get it.'),
    '',
  ].join('\n')
  return new Response(text, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } })
}
