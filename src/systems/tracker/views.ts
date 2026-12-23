/** What the tracker looks like in Discord. Every view can be rebuilt from its buttons, so they work after a restart. */
import { ActionRowBuilder, ButtonBuilder, ButtonStyle, escapeMarkdown, StringSelectMenuBuilder, time, TimestampStyles, type APISelectMenuOption, type EmbedBuilder, type MessageActionRowComponentBuilder } from 'discord.js'
import { field, infoEmbed, num, when } from '@/bot/helpers/embeds'
import { CommandError } from '@/bot/helpers/errors'
import { clip } from '@/bot/helpers/text'
import { trackerUrl } from '@/lib/site/urls'
import {
  allProjects, FILTERS, getComments, getCommits, getFeature, getFeatures, getIssues, getProject, getReleases, getReport, getVersions, searchReports,
  type Filters, type Importance, type Person, type Project, type ProjectSummary, type Report, type ReportStatus, type ReportType,
} from './api'

export const TYPES: Record<ReportType, { label: string; icon: string }> = {
  BUG: { label: 'Bug', icon: '🐛' },
  IDEA: { label: 'Idea', icon: '💡' },
}
export const STATUSES: Record<ReportStatus, { label: string; color: number }> = {
  OPEN: { label: 'Open', color: 0xcdb17f },
  RESOLVED: { label: 'Resolved', color: 0x57a773 },
  DISAPPROVED: { label: 'Disapproved', color: 0xb5564f },
  INTEGRATED: { label: 'Integrated', color: 0x8b7cc8 },
}
export const IMPORTANCES: Record<Importance, string> = { LOW: 'Low', MEDIUM: 'Medium', HIGH: 'High', CRITICAL: 'Critical' }

export const SECTIONS = {
  overview: 'Overview', ideas: 'Ideas', bugs: 'Bugs', features: 'Features', versions: 'Versions', releases: 'GitHub releases', commits: 'GitHub commits', issues: 'GitHub issues',
} as const
export type Section = keyof typeof SECTIONS

const PER_PAGE = 8
const COMMENTS_PER_PAGE = 5

type Row = ActionRowBuilder<MessageActionRowComponentBuilder>
export interface View {
  embeds: EmbedBuilder[]
  components: Row[]
  allowedMentions: { parse: [] }
}

const view = (embed: EmbedBuilder, components: (Row | null)[] = []): View => ({ embeds: [embed], components: components.filter((c) => c !== null), allowedMentions: { parse: [] } })
const row = (...items: MessageActionRowComponentBuilder[]): Row => new ActionRowBuilder<MessageActionRowComponentBuilder>().addComponents(...items)

export const reportUrl = (id: string) => `${trackerUrl()}/reports/${id}`
export const projectUrl = (slug: string) => `${trackerUrl()}/projects/${slug}`
const ago = (iso: string) => time(new Date(iso), TimestampStyles.RelativeTime)
const plain = (text: string, max = 100) => escapeMarkdown(clip(text.replace(/\s+/g, ' ').trim(), max)).replace(/[[\]]/g, '\\$&')
const linked = (text: string, url: string) => `**[${plain(text) || 'Untitled'}](${url})**`
const person = (p: Person) => p.username ?? p.name
const author = (r: Report) => (r.author ? person(r.author) : r.authorName)
/** Discord doesn't show icon files. */
const picture = (url: string | null | undefined) => (url && /^https:/.test(url) && !/\.(ico|svg)(\?|$)/i.test(url) ? url : null)
const openButton = (url: string, label = 'Open on the website') => new ButtonBuilder().setLabel(label).setStyle(ButtonStyle.Link).setURL(url)

/** `to` makes the custom ID of a page. Pages start at 1. */
function pager(page: number, more: boolean, to: (page: number) => string, url: string): Row {
  const go = (label: string, target: number, on: boolean) => new ButtonBuilder().setCustomId(`tracker:${to(target)}`).setLabel(label).setStyle(ButtonStyle.Secondary).setDisabled(!on)
  return row(...(page > 1 || more ? [go('Previous', page - 1, page > 1), go('Next', page + 1, more)] : []), openButton(url))
}

function opener(placeholder: string, options: { label: string; value: string; description?: string; emoji?: string }[]): Row | null {
  if (!options.length) return null
  return row(
    new StringSelectMenuBuilder().setCustomId('tracker:open').setPlaceholder(placeholder).addOptions(
      options.map((o) => ({ ...o, label: clip(o.label.trim() || 'Untitled', 100), description: o.description ? clip(o.description, 100) : undefined, emoji: o.emoji ? { name: o.emoji } : undefined }) as APISelectMenuOption),
    ),
  )
}

const reportOptions = (reports: Report[]) =>
  reports.map((r) => ({ label: r.title, value: `r:${r.id}`, emoji: TYPES[r.type].icon, description: [r.project?.name, STATUSES[r.status].label, IMPORTANCES[r.importance]].filter(Boolean).join(' · ') }))

const reportLines = (reports: Report[]) =>
  reports.map((r) => `${TYPES[r.type].icon} ${linked(r.title, reportUrl(r.id))}\n${[r.project && plain(r.project.name, 40), STATUSES[r.status].label, `${IMPORTANCES[r.importance]} importance`, plain(author(r), 40), ago(r.createdAt)].filter(Boolean).join(' · ')}`)

const body = (embed: EmbedBuilder, lines: string[], none: string) => embed.setDescription(clip(lines.join('\n\n') || none, 4096))
const pageText = (page: number, pages: number, total: number, what: string) => ({ text: `${num(total)} ${what}${total === 1 ? '' : 's'}${pages > 1 ? ` · page ${page} of ${pages}` : ''}` })

function slice<T>(list: T[], page: number, size = PER_PAGE) {
  const pages = Math.max(1, Math.ceil(list.length / size))
  const at = Math.min(Math.max(1, page), pages)
  return { items: list.slice((at - 1) * size, at * size), page: at, pages }
}

// ── Search ────────────────────────────────────────────────────────────────────

/** The filters are kept in the link of the embed, which is the same search on the website. */
export function filtersFrom(url: string | null | undefined): Filters {
  const params = url && URL.canParse(url) ? new URL(url).searchParams : new URLSearchParams()
  return Object.fromEntries(FILTERS.flatMap((f) => (params.get(f) ? [[f, params.get(f)!]] : [])))
}

export async function searchView(filters: Filters, page = 1): Promise<View> {
  const [found, projects] = await Promise.all([searchReports(filters, page, PER_PAGE), filters.project ? allProjects() : []])
  const params = new URLSearchParams(filters)
  const url = `${trackerUrl()}/search${params.size ? `?${params}` : ''}`
  const { type, status, importance } = filters
  const used = [
    filters.project && `in **${plain(projects.find((p) => p.slug === filters.project)?.name ?? filters.project)}**`,
    type && `type **${TYPES[type as ReportType]?.label ?? type}**`,
    status && `status **${STATUSES[status as ReportStatus]?.label ?? status}**`,
    importance && `importance **${IMPORTANCES[importance as Importance] ?? importance}**`,
    filters.version && `version **${plain(filters.version)}**`,
    filters.tags && `tags **${plain(filters.tags)}**`,
    filters.dateFrom && `from **${filters.dateFrom.slice(0, 10)}**`,
    filters.dateTo && `until **${filters.dateTo.slice(0, 10)}**`,
  ].filter(Boolean)
  const lines = reportLines(found.reports)
  if (used.length) lines.unshift(`Showing ${used.join(', ')}`)
  if (!found.reports.length) lines.push('Nothing found. Try fewer words or filters.')
  const embed = infoEmbed(filters.q ? `Results for "${clip(filters.q, 200)}"` : 'Bugs and ideas').setURL(url).setFooter(pageText(page, found.pages, found.total, 'result'))
  return view(body(embed, lines, ''), [opener('Read a report', reportOptions(found.reports)), pager(page, page < found.pages, (p) => `s:${p}`, url)])
}

// ── One report, feature or issue ──────────────────────────────────────────────

export function reportEmbed(r: Report): EmbedBuilder {
  const image = picture(r.author?.image)
  return infoEmbed(`${TYPES[r.type].icon} ${r.title}`)
    .setURL(reportUrl(r.id))
    .setColor(STATUSES[r.status].color)
    .setAuthor({ name: clip(author(r) || 'Anonymous', 256), iconURL: image ?? undefined })
    .setDescription(clip(r.description, 3500))
    .setThumbnail(picture(r.project?.logoUrl))
    .addFields(
      field('Project', r.project && `[${plain(r.project.name)}](${projectUrl(r.project.slug)})`), field('Status', STATUSES[r.status].label), field('Importance', IMPORTANCES[r.importance]),
      ...(r.version ? [field('Version', plain(r.version))] : []),
      ...(r.tags.length ? [field('Tags', r.tags.map((t) => plain(t.name, 30)).join(', '))] : []),
      field('Sent', when(r.createdAt)),
      ...(Date.parse(r.updatedAt) - Date.parse(r.createdAt) > 60_000 ? [field('Updated', when(r.updatedAt))] : []),
      ...(r.features?.length ? [field('Became', clip(r.features.map((f) => plain(f.title)).join('\n'), 500), false)] : []),
    )
}

export async function reportView(id: string): Promise<View> {
  const [report, comments] = await Promise.all([getReport(id), getComments(id).catch(() => null)])
  if (!report) throw new CommandError('That report no longer exists.')
  const count = comments?.length ?? 0
  return view(reportEmbed(report), [
    row(
      new ButtonBuilder().setCustomId(`tracker:comments:${id}`).setLabel(count ? `Comments (${count})` : 'No comments').setStyle(ButtonStyle.Secondary).setDisabled(!count),
      ...(report.project ? [new ButtonBuilder().setCustomId(`tracker:project:${report.project.slug}`).setLabel('Project').setStyle(ButtonStyle.Secondary)] : []),
      openButton(reportUrl(id)),
    ),
  ])
}

export async function commentsView(id: string, wanted = 1): Promise<View> {
  const comments = await getComments(id)
  if (!comments) throw new CommandError('That report no longer exists.')
  const { items, page, pages } = slice(comments, wanted, COMMENTS_PER_PAGE)
  const embed = infoEmbed('Comments').setURL(reportUrl(id)).setFooter(pageText(page, pages, comments.length, 'comment'))
  return view(body(embed, items.map((c) => `**${plain(person(c.author), 60)}**${c.authorIsAdmin ? ' (staff)' : ''} · ${ago(c.createdAt)}\n${clip(c.body, 650)}`), 'No comments yet.'), [pager(page, page < pages, (p) => `c:${id}:${p}`, reportUrl(id))])
}

export async function featureView(id: string): Promise<View> {
  const f = await getFeature(id)
  if (!f) throw new CommandError('That feature no longer exists.')
  const url = f.project ? `${projectUrl(f.project.slug)}?tab=features` : trackerUrl()
  const embed = infoEmbed(f.title).setURL(url).setDescription(clip(f.description, 3500)).addFields(
    field('Project', f.project && `[${plain(f.project.name)}](${projectUrl(f.project.slug)})`), field('Added', when(f.createdAt)),
    ...(f.originalIdea ? [field('From the idea', linked(f.originalIdea.title, reportUrl(f.originalIdea.id)), false)] : []),
  )
  return view(embed, [row(openButton(url))])
}

export async function issueView(slug: string, number: string): Promise<View> {
  const issue = (await getIssues(slug))?.find((i) => i.id === number)
  if (!issue) throw new CommandError("That issue can't be found on GitHub right now.")
  const embed = infoEmbed(`${TYPES[issue.type].icon} #${issue.id} ${issue.title}`)
    .setURL(issue.url)
    .setColor(issue.state === 'OPEN' ? STATUSES.OPEN.color : STATUSES.RESOLVED.color)
    .setAuthor({ name: clip(issue.authorName, 256) })
    .setDescription(clip(issue.body || 'No description.', 3500))
    .addFields(field('Status', issue.state === 'OPEN' ? 'Open' : 'Closed'), field('Opened', when(issue.createdAt)), ...(issue.closedAt ? [field('Closed', when(issue.closedAt))] : []), ...(issue.labels.length ? [field('Labels', issue.labels.map((l) => plain(l)).join(', '))] : []))
  return view(embed, [row(openButton(issue.url, 'Open on GitHub'))])
}

// ── Projects ──────────────────────────────────────────────────────────────────

/** By its slug or name. People can type anything instead of picking from the list. */
export async function findProject(typed: string): Promise<ProjectSummary> {
  const wanted = typed.trim().toLowerCase()
  const found = (await allProjects()).find((p) => p.slug === wanted || p.name.toLowerCase() === wanted)
  if (!found) throw new CommandError(`There is no project called "${clip(typed, 100)}". Pick one from the list, or see them all with \`/tracker projects\`.`)
  return found
}

export async function projectsView(archived: boolean, wanted = 1): Promise<View> {
  const projects = (await allProjects()).filter((p) => p.isDiscontinued === archived)
  const { items, page, pages } = slice(projects, wanted)
  const url = archived ? `${trackerUrl()}/archive` : trackerUrl()
  const embed = infoEmbed(archived ? 'Discontinued projects' : 'Tutla projects').setURL(url).setFooter(pageText(page, pages, projects.length, 'project'))
  const lines = items.map((p) => `${linked(p.name, projectUrl(p.slug))}${p.summary ? `\n${plain(p.summary, 200)}` : ''}\n${p.bugCount} open bug${p.bugCount === 1 ? '' : 's'} · ${p.ideaCount} open idea${p.ideaCount === 1 ? '' : 's'} · ${p.featureCount} feature${p.featureCount === 1 ? '' : 's'}`)
  return view(body(embed, lines, archived ? 'No project was discontinued.' : 'There are no projects yet.'), [
    opener('Open a project', items.map((p) => ({ label: p.name, value: `o:${p.slug}`, description: p.summary ?? undefined }))),
    pager(page, page < pages, (n) => `p:${archived ? 1 : 0}:${n}`, url),
  ])
}

const sectionMenu = (slug: string, current: Section) =>
  row(new StringSelectMenuBuilder().setCustomId(`tracker:section:${slug}`).addOptions((Object.keys(SECTIONS) as Section[]).map((s) => ({ label: SECTIONS[s], value: s, default: s === current }))))

export const isSection = (value: string): value is Section => Object.hasOwn(SECTIONS, value)

async function overview(p: Project): Promise<EmbedBuilder> {
  const open = (type: ReportType) => searchReports({ project: p.slug, type, status: 'OPEN' }, 1, 1).then((r) => r.total)
  const [bugs, ideas, features, versions, releases] = await Promise.all([open('BUG'), open('IDEA'), getFeatures(p.slug), getVersions(p.slug), p.githubRepo ? getReleases(p.slug) : null])
  const release = releases?.[0]
  const version = versions?.[0]
  const links = p.links.filter((l) => /^https?:/.test(l.url)).map((l) => `[${plain(l.label, 40)}](${l.url})`)
  if (p.githubRepo && !p.links.some((l) => /github\.com/i.test(l.url))) links.unshift(`[GitHub](https://github.com/${p.githubRepo})`)
  return infoEmbed(p.name)
    .setDescription(clip([p.isDiscontinued && '**This project is discontinued.**', p.summary, p.description].filter(Boolean).join('\n\n') || 'No description.', 3000))
    .addFields(
      field('Open bugs', num(bugs)), field('Open ideas', num(ideas)), field('Features', num(features?.length)),
      ...(release ? [field('Latest release', `[${plain(release.name, 60)}](${release.url})${release.publishedAt ? `, ${ago(release.publishedAt)}` : ''}`)] : version ? [field('Latest version', `${plain(version.name, 60)}, ${ago(version.createdAt)}`)] : []),
      field('On the tracker since', when(p.createdAt)),
      ...(links.length ? [field('Links', links.slice(0, 8).join(' · '), false)] : []),
    )
}

export async function projectView(slug: string, section: Section = 'overview', wanted = 1): Promise<View> {
  const project = await getProject(slug)
  if (!project) throw new CommandError('That project no longer exists.')
  const menu = sectionMenu(slug, section)
  const at = (n: number) => `o:${slug}:${section}:${n}`
  const noRepo = project.githubRepo ? null : 'This project has no GitHub repository on the tracker.'

  if (section === 'overview') {
    return view((await overview(project)).setURL(projectUrl(slug)).setThumbnail(picture(project.logoUrl)), [menu, row(openButton(projectUrl(slug)))])
  }

  const url = `${projectUrl(slug)}${['ideas', 'bugs', 'features', 'commits'].includes(section) ? `?tab=${section}` : ''}`
  const embed = infoEmbed(`${clip(project.name, 200)}: ${SECTIONS[section]}`).setURL(url).setThumbnail(picture(project.logoUrl))

  if (section === 'ideas' || section === 'bugs') {
    const { reports, total, pages } = await searchReports({ project: slug, type: section === 'ideas' ? 'IDEA' : 'BUG' }, wanted, PER_PAGE)
    // Every one of them is in this project, so its name isn't repeated.
    body(embed, reportLines(reports.map((r) => ({ ...r, project: undefined }))), section === 'ideas' ? 'No ideas yet. Send one with `/suggest`.' : 'No bugs reported.').setFooter(pageText(wanted, pages, total, section.slice(0, -1)))
    return view(embed, [opener('Read a report', reportOptions(reports)), menu, pager(wanted, wanted < pages, at, url)])
  }

  if (section === 'commits') {
    const found = noRepo ? null : await getCommits(slug, wanted)
    const lines = (found?.commits ?? []).map((c) => `[\`${c.sha}\`](${c.url}) ${plain(c.message)}\n${plain(c.authorLogin ?? c.authorName, 40)} · ${ago(c.date)}`)
    if (lines.length) embed.setFooter({ text: `Page ${wanted}` })
    return view(body(embed, lines, noRepo ?? 'No commits to show.'), [menu, pager(wanted, !!found?.hasMore, at, url)])
  }

  if (section === 'issues') {
    const issues = noRepo ? [] : ((await getIssues(slug)) ?? [])
    const { items, page, pages } = slice(issues, wanted)
    body(embed, items.map((i) => `${TYPES[i.type].icon} ${linked(`#${i.id} ${i.title}`, i.url)}\n${i.state === 'OPEN' ? 'Open' : 'Closed'} · ${plain(i.authorName, 40)} · ${ago(i.createdAt)}`), noRepo ?? 'No issues on GitHub.').setFooter(pageText(page, pages, issues.length, 'issue'))
    return view(embed, [opener('Read an issue', items.map((i) => ({ label: `#${i.id} ${i.title}`, value: `i:${slug}:${i.id}`, emoji: TYPES[i.type].icon }))), menu, pager(page, page < pages, at, url)])
  }

  if (section === 'features') {
    const features = (await getFeatures(slug)) ?? []
    const { items, page, pages } = slice(features, wanted)
    body(embed, items.map((f) => `**${plain(f.title)}** · ${ago(f.createdAt)}\n${plain(f.description, 200)}`), 'No features listed yet.').setFooter(pageText(page, pages, features.length, 'feature'))
    return view(embed, [opener('Read about a feature', items.map((f) => ({ label: f.title, value: `f:${f.id}` }))), menu, pager(page, page < pages, at, url)])
  }

  const lines =
    section === 'versions'
      ? ((await getVersions(slug)) ?? []).map((v) => `**${plain(v.name)}** · ${ago(v.createdAt)}${v.commitSha ? ` · ${project.githubRepo ? `[\`${v.commitSha.slice(0, 7)}\`](https://github.com/${project.githubRepo}/commit/${v.commitSha})` : `\`${v.commitSha.slice(0, 7)}\``}` : ''}`)
      : noRepo ? [] : ((await getReleases(slug)) ?? []).map((r) => `${linked(r.name, r.url)}${r.name === r.tagName ? '' : ` \`${r.tagName}\``}${r.prerelease ? ' · pre-release' : ''}${r.publishedAt ? ` · ${ago(r.publishedAt)}` : ''}`)
  const { items, page, pages } = slice(lines, wanted)
  body(embed, items, section === 'versions' ? 'No versions listed yet.' : (noRepo ?? 'No releases on GitHub.')).setFooter(pageText(page, pages, lines.length, section.slice(0, -1)))
  return view(embed, [menu, pager(page, page < pages, at, url)])
}
