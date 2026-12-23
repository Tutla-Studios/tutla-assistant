import { defineCommand, slash, required, named } from '@/bot/command'
import { infoEmbed, when } from '@/bot/helpers/embeds'
import { fetchJson } from '@/bot/helpers/http'
import { searchCommons, WIKI_HEADERS } from '@/bot/helpers/wikimedia'
import { clip } from '@/bot/helpers/text'
import { cached } from '@/lib/database/redis'

const ENGINES: Record<string, string> = { ddg: 'DuckDuckGo', tutla: 'Tutla blog', wm: 'Wikimedia', wiki: 'Wikipedia', uns: 'Universities' }

interface DdgTopic {
  Name?: string
  Text?: string
  FirstURL?: string
  Topics?: DdgTopic[]
}

async function duckduckgo(query: string, results: number): Promise<string> {
  const data = await fetchJson<{ RelatedTopics: DdgTopic[]; AbstractText?: string; AbstractURL?: string }>(
    `https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_html=1`,
  )
  let out = ''
  if (data.AbstractText) out += `${data.AbstractText} (<${data.AbstractURL}>)\n`
  for (const topic of data.RelatedTopics.slice(0, results)) {
    if (topic.Name) {
      out += `### ${topic.Name}\n`
      for (const t of topic.Topics ?? []) {
        if (t.Text) out += ` - [${t.Text}](<${t.FirstURL}>)\n`
      }
      out += '\n'
    } else if (topic.Text) {
      out += `[${topic.Text}](<${topic.FirstURL}>)\n`
    }
  }
  return out
}

async function wikimedia(query: string, results: number): Promise<string> {
  let out = ''
  for (const page of await searchCommons(query, results)) {
    const url = page.imageinfo?.[0]?.url
    const name = String(page.title ?? 'Image').replace(/^File:|\.\w+$/g, '').replace(/[[\]_]/g, ' ')
    if (url) out += `[${name}](${url})\n`
  }
  return out
}

/** Like python's wikipedia.summary(query, sentences=n). */
async function wikipedia(query: string, sentences: number): Promise<string> {
  const search = await fetchJson<any>(
    `https://en.wikipedia.org/w/api.php?action=query&list=search&format=json&srlimit=1&srsearch=${encodeURIComponent(query)}`,
    { headers: WIKI_HEADERS },
  )
  const title: string | undefined = search.query?.search?.[0]?.title
  if (!title) return `No Wikipedia page found.`
  const summary = await fetchJson<any>(
    `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replaceAll(' ', '_'))}`,
    { headers: WIKI_HEADERS },
  )
  const extract: string = summary.extract ?? ''
  const parts = extract.match(/[^.!?]+[.!?]+(\s|$)/g) ?? [extract]
  return `**${summary.title}**\n${parts.slice(0, sentences).join('').trim()}`
}

async function universities(country: string): Promise<string> {
  const list = await fetchJson<{ name: string; web_pages: string[] }[]>(
    `http://universities.hipolabs.com/search?country=${encodeURIComponent(country.toLowerCase())}`,
  )
  let out = ''
  for (const u of list.slice(0, 5)) out += `- [${u.name}](<${u.web_pages[0]}>)\n`
  return out
}

interface BlogPost {
  slug: string
  title: string
  summary: string
  tags?: string[]
  author: string
  publishedAt: string | null
  createdAt: string
}

/** Posts on tutla.net/blog. Its API has no search, so this ranks them itself. */
async function tutla(query: string, results: number): Promise<string> {
  const posts = await cached('search:tutla-blog', 10 * 60, async () => {
    const all: BlogPost[] = []
    for (let page = 1, pages = 1; page <= pages && page <= 10; page++) {
      const data = await fetchJson<{ blogs: BlogPost[]; totalPages: number }>(`https://tutla.net/api/blogs?limit=50&page=${page}`)
      all.push(...data.blogs)
      pages = data.totalPages
    }
    return all
  })
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  const score = (p: BlogPost) => {
    const [title, summary, tags] = [p.title, p.summary ?? '', (p.tags ?? []).join(' ')].map((t) => t.toLowerCase())
    // Every word has to appear somewhere.
    if (!words.every((w) => `${title} ${summary} ${tags}`.includes(w))) return 0
    return words.reduce((sum, w) => sum + (title.includes(w) ? 3 : 0) + (tags.includes(w) ? 2 : 0) + (summary.includes(w) ? 1 : 0), 0)
  }
  return posts
    .map((p) => ({ p, s: score(p) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s)
    .slice(0, results)
    .map(({ p }) => `### [${p.title}](https://tutla.net/blog/${p.slug})\n${clip(p.summary ?? '', 300)}\n-# ${p.author}, ${when(p.publishedAt ?? p.createdAt)}`)
    .join('\n')
}

export default defineCommand({
  category: 'Computing',
  help: 'Searches DuckDuckGo, Wikipedia, Wikimedia, the Tutla blog, or universities by country.',
  data: slash('search', 'Search the web')
    .addStringOption((o) =>
      o
        .setName('engine')
        .setDescription('Select a search engine')
        .setRequired(true)
        .addChoices(
          { name: 'DuckDuckGo', value: 'ddg' },
          { name: 'Tutla blog', value: 'tutla' },
          { name: 'Wikimedia', value: 'wm' },
          { name: 'Wikipedia', value: 'wiki' },
          { name: 'Universities in a country', value: 'uns' },
        ),
    )
    .addStringOption(required('search', 'Search query'))
    .addIntegerOption(named('results', 'Number of results (default 3)', { min: 1, max: 10 })),

  async execute(ctx) {
    const engine = ctx.options.getString('engine', true)
    const query = ctx.options.getString('search', true)
    const results = ctx.options.getInteger('results') ?? 3

    await ctx.deferReply()

    let out: string
    switch (engine) {
      case 'ddg':
        out = await duckduckgo(query, results)
        break
      case 'wm':
        out = await wikimedia(query, results)
        break
      case 'wiki':
        out = await wikipedia(query, results)
        break
      case 'uns':
        out = await universities(query)
        break
      default:
        out = await tutla(query, results)
    }
    const embed = infoEmbed(`${ENGINES[engine]}: ${query}`).setDescription(clip(out.trim(), 4000) || 'Nothing found.')
    if (engine === 'wm') {
      const picture = out.match(/\((https:[^)\s]+\.(?:jpe?g|png|gif|webp))\b/i)?.[1]
      if (picture) embed.setImage(picture)
    }
    await ctx.editReply({ embeds: [embed] })
  },
})
