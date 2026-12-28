/** /tutla-wiki: search and read the Tutla Wiki, its API references and its FAQs, from Discord. */
import { StringSelectMenuBuilder, type AutocompleteInteraction, type EmbedBuilder, type InteractionEditReplyOptions } from 'discord.js'
import { defineCommand, named, required, slash, subcommand } from '@/bot/command'
import { field, infoEmbed } from '@/bot/helpers/embeds'
import { CommandError } from '@/bot/helpers/errors'
import { linkButton, row } from '@/bot/helpers/replies'
import {
  best,
  discordMarkdown,
  searchWiki,
  wikiEntry,
  wikiIndex,
  wikiIndexNow,
  wikiPage,
  wikiUrl,
  type WikiEntry,
  type WikiFaq,
  type WikiIndex,
  type WikiPage,
  type WikiRefEntry,
} from '@/lib/site/wiki'

// A suggestion's value says what to open: "p|/tusk/install", "r|tusk|group|entry" or "f|tusk|question-slug".
const pageKey = (path: string) => `p|${path}`.slice(0, 100)
const entryKey = (e: { project: string; group: string; id: string }) => `r|${e.project}|${e.group}|${e.id}`.slice(0, 100)
const faqKey = (f: WikiFaq) => `f|${f.project}|${f.slug}`.slice(0, 100)

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s)
const choice = (name: string, value: string) => ({ name: clip(name, 100), value })
const abs = (u: string) => (/^https?:/.test(u) ? u : `${wikiUrl()}${u.startsWith('/') ? '' : '/'}${u}`)

/** The index for autocomplete: what's loaded, or what loads within two seconds. */
async function quickIndex(): Promise<WikiIndex | null> {
  const now = wikiIndexNow()
  if (now) return now
  return Promise.race([wikiIndex().catch(() => null), new Promise<null>((r) => setTimeout(() => r(null), 2000))])
}

const entryLabel = (e: WikiRefEntry) => `${e.name}${e.kind ? ` (${e.kind})` : ''} · ${e.projectTitle} › ${e.groupName}`
const entryFields = (e: WikiRefEntry): [string, ...(string | undefined)[]] => [e.name, e.signature, e.summary, e.groupName, e.projectTitle, e.project]
const faqFields = (f: WikiFaq): [string, ...(string | undefined)[]] => [f.question, f.answer, f.projectTitle, f.project]
const pageFields = (p: WikiIndex['pages'][number]): [string, ...(string | undefined)[]] => [p.title, p.path.replace(/[/_-]/g, ' '), p.projectTitle]

const inProject = (project: string | null) => <T extends { project: string }>(t: T) => !project || t.project === project

// ─── Showing things ──────────────────────────────────────────────────────────

const open = (url: string, label = 'Open on the wiki') => linkButton(label, url)

function pageReply(p: WikiPage): InteractionEditReplyOptions {
  const url = abs(p.url ?? p.path)
  const body = discordMarkdown(p.markdown ?? '', 1800)
  const embed = infoEmbed(p.title)
    .setURL(url)
    .setDescription([p.summary && `*${p.summary}*`, body].filter(Boolean).join('\n\n').slice(0, 4000) || 'This page is empty.')
    .setFooter({ text: `Tutla Wiki · ${p.path}` })
  const buttons = [open(url), ...(p.edit_url ? [linkButton('Edit this page', p.edit_url)] : [])]
  return { embeds: [embed], components: [row(...buttons)] }
}

function entryReply(e: WikiEntry): InteractionEditReplyOptions {
  const sig = e.signature || (e.method && e.path ? `${e.method} ${e.path}` : null)
  const lines = [sig && `\`\`\`\n${clip(sig, 900)}\n\`\`\``, e.deprecated && '⚠️ **Deprecated.**', e.summary].filter(Boolean)
  const embed = infoEmbed(`${e.name}${e.kind ? ` (${e.kind})` : ''}`)
    .setURL(e.url)
    .setDescription(lines.join('\n').slice(0, 4000) || 'No description yet.')
    .setFooter({ text: `${e.project} API reference › ${e.group?.name ?? ''}${e.since ? ` · since ${e.since}` : ''}` })
  const param = (p: WikiEntry['params'][number]) =>
    `\`${p.name}\`${p.type ? ` *${p.type}*` : ''}${p.required === false ? ' (optional)' : ''}${p.default ? ` = \`${p.default}\`` : ''}${p.description ? `: ${p.description}` : ''}`
  if (e.params?.length) embed.addFields(field('Parameters', e.params.slice(0, 12).map(param).join('\n'), false))
  if (e.fields?.length) embed.addFields(field('Fields', e.fields.slice(0, 12).map(param).join('\n'), false))
  if (e.returns && (e.returns.type || e.returns.description)) {
    embed.addFields(field('Returns', [e.returns.type && `*${e.returns.type}*`, e.returns.description].filter(Boolean).join(': '), false))
  }
  const ex = e.examples?.[0]
  if (ex?.code) embed.addFields(field(ex.title || 'Example', `\`\`\`${ex.language ?? ''}\n${clip(ex.code, 980)}\n\`\`\``, false))
  // Entries without structured parts keep their text in the Markdown.
  if (!e.params?.length && !e.fields?.length && !ex && e.markdown) {
    const more = discordMarkdown(e.markdown, 1000)
    if (more && more !== e.summary) embed.addFields(field('Details', more, false))
  }
  return { embeds: [embed], components: [row(open(e.url))] }
}

function faqReply(f: WikiFaq): InteractionEditReplyOptions {
  const embed = infoEmbed(f.question)
    .setURL(f.url)
    .setDescription(discordMarkdown(f.answer, 3500) || 'No answer yet.')
    .setFooter({ text: `How do I · ${f.projectTitle}` })
  return { embeds: [embed], components: [row(open(f.url, 'Open the FAQ'), linkButton('All questions', `${wikiUrl()}/how-do-i`))] }
}

/** Opens what a suggestion or a menu pick points to. Null when it no longer exists. */
async function openKey(key: string): Promise<InteractionEditReplyOptions | null> {
  const [kind, a, b, c] = key.split('|')
  if (kind === 'p' && a) {
    const page = await wikiPage(a)
    if (page?.moved_to) {
      const parts = new URL(page.moved_to).pathname.split('/').filter(Boolean) // /<project>/api-reference/<group>/<entry>
      if (parts[1] === 'api-reference' && parts[3]) {
        const entry = await wikiEntry(parts[0], parts[2], parts[3])
        if (entry) return entryReply(entry)
      }
      return { content: `That page moved: ${page.moved_to}`, embeds: [], components: [] }
    }
    return page ? pageReply(page) : null
  }
  if (kind === 'r' && a && b && c) {
    const entry = await wikiEntry(a, b, c)
    return entry ? entryReply(entry) : null
  }
  if (kind === 'f' && a && b) {
    const index = await wikiIndex()
    const faq = index.faqs.find((f) => f.project === a && f.slug.startsWith(b))
    return faq ? faqReply(faq) : null
  }
  return null
}

// ─── Searching ───────────────────────────────────────────────────────────────

interface Result { key: string; title: string; detail: string; url: string; kind: string }

async function searchAll(query: string, project: string | null): Promise<Result[]> {
  const [index, hits] = await Promise.all([wikiIndex(), searchWiki(query, 15)])
  const results: Result[] = []
  const seen = new Set<string>()
  const add = (r: Result) => {
    const id = r.url.replace(/[#?].*$/, '').toLowerCase()
    if (seen.has(id)) return
    seen.add(id)
    results.push(r)
  }
  const only = inProject(project)
  // An exact API name first: "send-edit-reply", "Player.teleport".
  for (const e of best(index.entries.filter(only), query, entryFields, 3)) {
    add({ key: entryKey(e), title: e.name, detail: `${e.projectTitle} API › ${e.groupName}${e.summary ? `: ${e.summary}` : ''}`, url: e.url, kind: 'API' })
  }
  for (const f of best(index.faqs.filter(only), query, faqFields, 2)) {
    add({ key: faqKey(f), title: f.question, detail: `How do I · ${f.projectTitle}`, url: f.url, kind: 'FAQ' })
  }
  for (const h of hits) {
    const path = h.path.startsWith('/') ? h.path : `/${h.path}`
    if (project && !path.startsWith(`/${project}`) && !path.startsWith(`/how-do-i/${project}/`)) continue
    const how = path.match(/^\/how-do-i\/([^/]+)\/([^/]+)/)
    const faq = how && index.faqs.find((f) => f.project === how[1] && f.slug === how[2])
    const ref = path.match(/^\/([^/]+)\/api-reference\/([^/]+)\/([^/#]+)/)
    const key = faq ? faqKey(faq) : ref ? entryKey({ project: ref[1], group: ref[2], id: ref[3] }) : pageKey(path)
    add({ key, title: h.title, detail: h.summary || path, url: abs(h.url ?? path), kind: faq ? 'FAQ' : ref ? 'API' : 'Page' })
  }
  return results.slice(0, 10)
}

function resultsReply(query: string, results: Result[]): InteractionEditReplyOptions {
  const embed: EmbedBuilder = infoEmbed(clip(`Tutla Wiki: ${query}`, 256))
    .setURL(`${wikiUrl()}/?q=${encodeURIComponent(query)}`)
    .setDescription(results.map((r, i) => `**${i + 1}. [${clip(r.title, 90)}](${r.url})** · ${r.kind}\n${clip(r.detail, 140)}`).join('\n\n').slice(0, 4000))
    .setFooter({ text: 'Pick one below to read it here.' })
  const menu = new StringSelectMenuBuilder()
    .setCustomId('tutla-wiki:open')
    .setPlaceholder('Read a result here')
    .addOptions(results.map((r, i) => ({ label: clip(`${i + 1}. ${r.title}`, 100), description: clip(`${r.kind} · ${r.detail}`, 100), value: r.key })))
  return { embeds: [embed], components: [row(menu)] }
}

const notFound = (what: string, query: string) =>
  new CommandError(`Nothing on the Tutla Wiki matches "${clip(query, 80)}"${what}. Try other words, or browse ${wikiUrl()}.`)

// ─── Suggestions ─────────────────────────────────────────────────────────────

async function suggest(ctx: AutocompleteInteraction) {
  const focused = ctx.options.getFocused(true)
  const typed = String(focused.value ?? '').trim()
  const index = await quickIndex()
  if (!index) return ctx.respond(typed ? [choice(`Search for "${typed}"`, typed.slice(0, 100))] : [])
  const sub = ctx.options.getSubcommand()
  const project = ctx.options.getString('project')?.toLowerCase() || null
  const only = inProject(project)

  if (focused.name === 'project') {
    const list = sub === 'reference' ? index.projects.filter((p) => p.hasReference) : sub === 'howdoi' ? index.projects.filter((p) => index.faqs.some((f) => f.project === p.id)) : index.projects
    return ctx.respond(best(list, typed, (p) => [p.title, p.id]).map((p) => choice(p.title, p.id)))
  }

  if (sub === 'reference') {
    const list = best(index.entries.filter(only), typed, entryFields, 25)
    return ctx.respond(list.map((e) => choice(entryLabel(e), entryKey(e))))
  }
  if (sub === 'howdoi') {
    const list = best(index.faqs.filter(only), typed, faqFields, 25)
    return ctx.respond(list.map((f) => choice(`${f.question} · ${f.projectTitle}`, faqKey(f))))
  }
  if (sub === 'page') {
    const list = best(index.pages.filter(only), typed, pageFields, 25)
    return ctx.respond(list.map((p) => choice(`${p.title} · ${p.path}`, pageKey(p.path))))
  }
  // search: what they typed, then the closest pages, API entries and questions.
  if (!typed) return ctx.respond([])
  const out = [choice(`Search for "${typed}"`, typed.slice(0, 100))]
  out.push(...best(index.entries.filter(only), typed, entryFields, 8).map((e) => choice(`API: ${entryLabel(e)}`, entryKey(e))))
  out.push(...best(index.faqs.filter(only), typed, faqFields, 6).map((f) => choice(`How do I: ${f.question}`, faqKey(f))))
  out.push(...best(index.pages.filter(only), typed, pageFields, 10).map((p) => choice(`Page: ${p.title} · ${p.path}`, pageKey(p.path))))
  return ctx.respond(out.slice(0, 25))
}

const isKey = (v: string) => /^[prf]\|/.test(v)

export default defineCommand({
  category: 'Info',
  help: 'Searches and reads the Tutla Wiki: its pages, the API reference of every Tutla project, and the How do I FAQs.',
  example: '/tutla-wiki howdoi question: How do I install TuSK?',
  subcommands: {
    search: { help: 'Searches the whole Tutla Wiki, its API references and FAQs included, and lets you read any result in Discord.', example: '/tutla-wiki search query: send embed' },
    reference: { help: 'Finds a function, method, event or endpoint in the API reference of any Tutla project and shows its signature, parameters and an example.', example: '/tutla-wiki reference query: send-edit-reply' },
    page: { help: 'Shows a page of the Tutla Wiki in Discord.', example: '/tutla-wiki page path: /tusk/install' },
    howdoi: { help: 'Answers a "How do I…?" question from the FAQs of the Tutla projects, with a link to its page on the wiki.', example: '/tutla-wiki howdoi question: How do I install TuSK?' },
  },
  cooldown: 2,
  data: slash('tutla-wiki', 'Search and read the Tutla Wiki')
    .addSubcommand(
      subcommand('search', 'Search the whole wiki, API references and FAQs included')
        .addStringOption((o) => required('query', 'What to look for')(o).setAutocomplete(true).setMaxLength(100))
        .addStringOption((o) => named('project', 'Only this project')(o).setAutocomplete(true)),
    )
    .addSubcommand(
      subcommand('reference', 'Look something up in a Tutla project\'s API reference')
        .addStringOption((o) => required('query', 'A function, method, event or endpoint')(o).setAutocomplete(true).setMaxLength(100))
        .addStringOption((o) => named('project', 'Only this project')(o).setAutocomplete(true)),
    )
    .addSubcommand(
      subcommand('page', 'Show a wiki page')
        .addStringOption((o) => required('path', 'The page, like /tusk/install')(o).setAutocomplete(true).setMaxLength(200)),
    )
    .addSubcommand(
      subcommand('howdoi', 'Open the FAQ answer to a "How do I…?" question')
        .addStringOption((o) => required('question', 'What you want to do')(o).setAutocomplete(true).setMaxLength(100))
        .addStringOption((o) => named('project', 'Only this project')(o).setAutocomplete(true)),
    ),

  async execute(ctx) {
    await ctx.deferReply()
    const sub = ctx.options.getSubcommand()
    const project = ctx.options.getString('project')?.trim().toLowerCase() || null
    const input = (ctx.options.getString('query') ?? ctx.options.getString('question') ?? ctx.options.getString('path') ?? '').trim()
    if (!input) throw new CommandError('Tell me what to look for.')

    // A picked suggestion opens straight away.
    if (isKey(input)) {
      const reply = await openKey(input)
      if (!reply) throw new CommandError("That isn't on the wiki any more. Try searching for it.")
      await ctx.editReply(reply)
      return
    }

    const index = await wikiIndex()
    const only = inProject(project)
    if (project && !index.projects.some((p) => p.id === project)) throw new CommandError(`The wiki has no project called "${clip(project, 60)}".`)

    if (sub === 'howdoi') {
      const [top, ...others] = best(index.faqs.filter(only), input, faqFields, 6)
      if (!top) {
        // No FAQ answers it: say so, and point at the closest pages instead.
        const results = await searchAll(input, project)
        if (!results.length) throw notFound(' in the FAQs', input)
        const reply = resultsReply(input, results)
        await ctx.editReply({ ...reply, content: `No FAQ answers that yet, but these pages might. All questions are at ${wikiUrl()}/how-do-i` })
        return
      }
      const reply = faqReply(top)
      if (others.length) {
        const menu = new StringSelectMenuBuilder()
          .setCustomId('tutla-wiki:open')
          .setPlaceholder('Not it? Other questions')
          .addOptions(others.map((f) => ({ label: clip(f.question, 100), description: clip(f.projectTitle, 100), value: faqKey(f) })))
        reply.components = [...(reply.components ?? []), row(menu)]
      }
      await ctx.editReply(reply)
      return
    }

    if (sub === 'reference') {
      const hits = best(index.entries.filter(only), input, entryFields, 10)
      if (!hits.length) throw notFound(project ? ` in that project's API reference` : ' in the API references', input)
      const entry = await wikiEntry(hits[0].project, hits[0].group, hits[0].id)
      if (!entry) throw new CommandError("The wiki couldn't show that entry. Try again in a minute.")
      const reply = entryReply(entry)
      if (hits.length > 1) {
        const menu = new StringSelectMenuBuilder()
          .setCustomId('tutla-wiki:open')
          .setPlaceholder('Not it? Other matches')
          .addOptions(hits.slice(1).map((e) => ({ label: clip(e.name, 100), description: clip(`${e.projectTitle} › ${e.groupName}${e.summary ? `: ${e.summary}` : ''}`, 100), value: entryKey(e) })))
        reply.components = [...(reply.components ?? []), row(menu)]
      }
      await ctx.editReply(reply)
      return
    }

    if (sub === 'page') {
      const path = input.replace(/^https?:\/\/[^/]+/i, '').replace(/[?#].*$/, '')
      const direct = path.startsWith('/') || path.includes('/') ? await openKey(pageKey(`/${path.replace(/^\/+/, '')}`)) : null
      if (direct) {
        await ctx.editReply(direct)
        return
      }
      const [top] = best(index.pages, input, pageFields, 1)
      const reply = top && (await openKey(pageKey(top.path)))
      if (!reply) throw notFound(' as a page', input)
      await ctx.editReply(reply)
      return
    }

    const results = await searchAll(input, project)
    if (!results.length) throw notFound('', input)
    await ctx.editReply(resultsReply(input, results))
  },

  autocomplete: suggest,

  async select(i) {
    if (i.customId !== 'tutla-wiki:open' || !i.isStringSelectMenu()) return
    await i.deferReply()
    const reply = await openKey(i.values[0])
    if (!reply) throw new CommandError("That isn't on the wiki any more.")
    await i.editReply(reply)
  },
})
