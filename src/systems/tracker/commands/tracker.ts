import { SlashCommandBuilder, type AnySelectMenuInteraction, type AutocompleteInteraction, type ButtonInteraction, type ChatInputCommandInteraction } from 'discord.js'
import { CommandCategory, CommandScope, type CommandMeta } from '@/bot/command-types'
import { searchReports, type Filters } from '@/systems/tracker/api'
import { suggestProjects } from '@/systems/tracker/submit'
import { commentsView, featureView, filtersFrom, findProject, IMPORTANCES, isSection, issueView, projectsView, projectView, reportView, searchView, SECTIONS, STATUSES, TYPES } from '@/systems/tracker/views'
import { CommandError } from '@/bot/helpers/errors'
import { clip } from '@/bot/helpers/text'

export const scope = CommandScope.All
export const category = CommandCategory.Bot
export const help = 'Browses the public tracker of every Tutla project: bugs, ideas, features, versions and what happens on GitHub.'
export const subcommands: Record<string, CommandMeta> = {
  search: { help: 'Searches the bugs and ideas of every Tutla project. Leave everything out to see the newest.', example: '/tracker search words:seed' },
  view: { help: 'Shows a bug or idea with its status and comments. Type to search for it, or paste its link.' },
  projects: { help: 'Lists every Tutla project, with how many bugs and ideas are open.' },
  project: { help: 'Shows everything about a project: its bugs, ideas, features and versions, and its releases, commits and issues on GitHub.' },
}

const choices = <T>(list: Record<string, T>, name: (item: T) => string) => Object.entries(list).map(([value, item]) => ({ name: name(item), value }))

export const data = new SlashCommandBuilder()
  .setName('tracker')
  .setDescription('Bugs, ideas and features of every Tutla project')
  .addSubcommand((s) =>
    s
      .setName('search')
      .setDescription('Search bugs and ideas')
      .addStringOption((o) => o.setName('words').setDescription('What to look for in titles, descriptions and authors').setMaxLength(200))
      .addStringOption((o) => o.setName('project').setDescription('Only of this project').setAutocomplete(true).setMaxLength(100))
      .addStringOption((o) => o.setName('type').setDescription('Only bugs or only ideas').addChoices(choices(TYPES, (t) => t.label)))
      .addStringOption((o) => o.setName('status').setDescription('Only with this status').addChoices(choices(STATUSES, (t) => t.label)))
      .addStringOption((o) => o.setName('importance').setDescription('Only with this importance').addChoices(choices(IMPORTANCES, (t) => t)))
      .addStringOption((o) => o.setName('tags').setDescription('Only with one of these tags. Separate them with commas').setMaxLength(200))
      .addStringOption((o) => o.setName('version').setDescription('Only about this version').setMaxLength(50))
      .addStringOption((o) => o.setName('from').setDescription('Only sent on or after this day, like 2026-12-31').setMaxLength(10))
      .addStringOption((o) => o.setName('until').setDescription('Only sent on or before this day, like 2026-12-31').setMaxLength(10)),
  )
  .addSubcommand((s) =>
    s.setName('view').setDescription('Show a bug or idea').addStringOption((o) => o.setName('report').setDescription('Type to search, or paste a link').setRequired(true).setAutocomplete(true).setMaxLength(200)),
  )
  .addSubcommand((s) => s.setName('projects').setDescription('List the projects').addBooleanOption((o) => o.setName('discontinued').setDescription('Show the discontinued ones instead')))
  .addSubcommand((s) =>
    s
      .setName('project')
      .setDescription('Show everything about a project')
      .addStringOption((o) => o.setName('project').setDescription('Which project').setRequired(true).setAutocomplete(true).setMaxLength(100))
      .addStringOption((o) => o.setName('show').setDescription('What to show first').addChoices(choices(SECTIONS, (t) => t))),
  )

export async function autocomplete(ctx: AutocompleteInteraction) {
  if (ctx.options.getFocused(true).name === 'project') return suggestProjects(ctx, true)
  // Discord waits 3 seconds at most.
  const { reports } = await searchReports({ q: ctx.options.getFocused().trim() }, 1, 25, 2500)
  await ctx.respond(reports.map((r) => ({ name: clip(`${TYPES[r.type].icon} ${r.title} (${r.project?.name})`, 100), value: r.id })))
}

/** Midnight in UTC, or the end of that day. */
function day(text: string | null, end = false): string | undefined {
  if (!text) return undefined
  const date = new Date(`${text.trim()}T${end ? '23:59:59.999' : '00:00:00.000'}Z`)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text.trim()) || Number.isNaN(date.getTime())) throw new CommandError(`"${text}" isn't a date I understand. Write it like 2026-12-31.`)
  return date.toISOString()
}

export async function execute(ctx: ChatInputCommandInteraction) {
  const o = ctx.options
  await ctx.deferReply()
  switch (o.getSubcommand()) {
    case 'search': {
      const project = o.getString('project')
      const filters: Filters = {
        q: o.getString('words')?.trim(), project: project ? (await findProject(project)).slug : undefined,
        type: o.getString('type') ?? undefined, status: o.getString('status') ?? undefined, importance: o.getString('importance') ?? undefined,
        version: o.getString('version')?.trim(), tags: o.getString('tags')?.toLowerCase().split(',').map((t) => t.trim()).filter(Boolean).join(','),
        dateFrom: day(o.getString('from')), dateTo: day(o.getString('until'), true),
      }
      await ctx.editReply(await searchView(Object.fromEntries(Object.entries(filters).filter(([, v]) => v))))
      return
    }
    case 'view': {
      const typed = o.getString('report', true).trim()
      const id = typed.match(/\/reports\/([a-z0-9]+)/i)?.[1] ?? typed.match(/^c[a-z0-9]{20,30}$/)?.[0]
      // Pressing enter without picking one searches for what they typed.
      await ctx.editReply(await (id ? reportView(id) : searchView({ q: typed })))
      return
    }
    case 'projects':
      await ctx.editReply(await projectsView(o.getBoolean('discontinued') ?? false))
      return
    case 'project': {
      const show = o.getString('show') ?? 'overview'
      await ctx.editReply(await projectView((await findProject(o.getString('project', true))).slug, isSection(show) ? show : 'overview'))
    }
  }
}

const pageOf = (text: string | undefined) => Math.max(1, Number(text) || 1)

export async function button(i: ButtonInteraction) {
  const [, action, a, b, c] = i.customId.split(':')
  // These open something new, only for the person who pressed. The others turn the page.
  if (action === 'comments' || action === 'project') {
    await i.deferReply({ ephemeral: true })
    await i.editReply(await (action === 'comments' ? commentsView(a) : projectView(a)))
    return
  }
  await i.deferUpdate()
  switch (action) {
    case 's':
      await i.editReply(await searchView(filtersFrom(i.message.embeds[0]?.url), pageOf(a)))
      return
    case 'p':
      await i.editReply(await projectsView(a === '1', pageOf(b)))
      return
    case 'c':
      await i.editReply(await commentsView(a, pageOf(b)))
      return
    case 'o':
      await i.editReply(await projectView(a, isSection(b) ? b : 'overview', pageOf(c)))
  }
}

export async function select(i: AnySelectMenuInteraction) {
  const [, action, slug] = i.customId.split(':')
  const value = i.values[0]
  if (action === 'section') {
    await i.deferUpdate()
    await i.editReply(await projectView(slug, isSection(value) ? value : 'overview'))
    return
  }
  await i.deferReply({ ephemeral: true })
  const [kind, a, b] = value.split(':')
  await i.editReply(await (kind === 'r' ? reportView(a) : kind === 'f' ? featureView(a) : kind === 'i' ? issueView(a, b) : projectView(a)))
}
