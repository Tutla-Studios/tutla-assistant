/** /suggest and /report: the same window, for ideas and for bugs. Anyone can use them, without a Tutla account. */
import { LabelBuilder, ModalBuilder, TextInputBuilder, TextInputStyle, type AutocompleteInteraction, type ChatInputCommandInteraction, type ModalSubmitInteraction } from 'discord.js'
import { defineCommand, named, slash, type Command } from '@/bot/command'
import { infoEmbed } from '@/bot/helpers/embeds'
import { CommandError } from '@/bot/helpers/errors'
import { clip } from '@/bot/helpers/text'
import { NO_PINGS } from '@/bot/helpers/replies'
import { allProjects, createReport, type Importance, type ReportType } from './api'
import { findProject, IMPORTANCES, reportEmbed, reportView } from './views'

/** Answers the "project" option of any command. */
export async function suggestProjects(ctx: AutocompleteInteraction, archived = false) {
  const typed = ctx.options.getFocused().trim().toLowerCase()
  const projects = (await allProjects()).filter((p) => (archived || !p.isDiscontinued) && (p.name.toLowerCase().includes(typed) || p.slug.includes(typed)))
  await ctx.respond(projects.slice(0, 25).map((p) => ({ name: clip(p.name, 100), value: p.slug })))
}

interface Texts {
  name: string
  type: ReportType
  help: string
  description: string
  window: string
  authorOption: string
  titleHint: string
  detailsHint: string
}

export function submitCommand(t: Texts): Command {
  const data = slash(t.name, t.description)
    .addStringOption((o) => o.setName('project').setDescription('The Tutla project it is about').setRequired(true).setAutocomplete(true).setMaxLength(100))
    .addUserOption(named('author', t.authorOption))
    .addStringOption((o) =>
      o.setName('importance').setDescription('How important it is. Medium if you leave it out').addChoices(Object.entries(IMPORTANCES).map(([value, name]) => ({ name, value }))),
    )

  async function execute(ctx: ChatInputCommandInteraction) {
    const project = await findProject(ctx.options.getString('project', true))
    const credit = ctx.options.getUser('author')
    const text = (id: string, style: TextInputStyle, max: number, min = 0) => new TextInputBuilder().setCustomId(id).setStyle(style).setMaxLength(max).setMinLength(min).setRequired(min > 0)
    await ctx.showModal(
      new ModalBuilder()
        .setCustomId(`${t.name}:${ctx.options.getString('importance') ?? 'MEDIUM'}:${credit?.id ?? ''}:${project.slug}`)
        .setTitle(clip(`${t.window} ${project.name}`, 45))
        .addLabelComponents(
          new LabelBuilder().setLabel('Title').setDescription(t.titleHint).setTextInputComponent(text('title', TextInputStyle.Short, 200, 3)),
          new LabelBuilder().setLabel('Details').setDescription(t.detailsHint).setTextInputComponent(text('details', TextInputStyle.Paragraph, 4000, 10)),
          new LabelBuilder().setLabel('Version').setDescription('Optional. The version of the project you use.').setTextInputComponent(text('version', TextInputStyle.Short, 50)),
          new LabelBuilder().setLabel('Tags').setDescription('Optional. Separate them with commas. Everything here is public on the tracker.').setTextInputComponent(text('tags', TextInputStyle.Short, 200)),
        ),
    )
  }

  async function modal(i: ModalSubmitInteraction) {
    const [, importance, creditId, projectSlug] = i.customId.split(':')
    const value = (id: string) => i.fields.getTextInputValue(id).trim()
    const title = value('title')
    const details = value('details')
    await i.deferReply()
    try {
      const credit = creditId ? await i.client.users.fetch(creditId) : i.user
      const sender = `\`@${i.user.username}\``
      const report = await createReport({
        projectSlug, type: t.type, title, importance: importance as Importance,
        description: `${details}\n\n${credit.id === i.user.id ? `Sent from Discord by ${sender}` : `By \`@${credit.username}\`, sent from Discord by ${sender}`}`,
        version: value('version') || undefined,
        // Written the same way as on the website.
        tags: [...new Set(value('tags').split(',').map((tag) => tag.toLowerCase().trim().replace(/[^\w\s-]/g, '').replace(/[\s_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30)).filter(Boolean))].slice(0, 10),
        authorName: clip(credit.displayName, 100),
      })
      if (!report) throw new CommandError('That project no longer exists.')
      // Sent: from here on, nothing may say that it failed.
      const shown = await reportView(report.id).catch(() => ({ embeds: [reportEmbed(report)] }))
      await i.editReply({ content: t.type === 'IDEA' ? 'Thanks, your idea is on the tracker.' : 'Thanks, your bug report is on the tracker.', ...shown, allowedMentions: NO_PINGS })
    } catch (err) {
      if (!(err instanceof CommandError)) console.error(`/${t.name} failed:`, err)
      // They may have written a lot: give it back.
      await i.deleteReply().catch(() => null)
      await i.followUp({
        content: `${err instanceof CommandError ? err.message : 'Oops! Something went wrong.'}\nThis is what you wrote, so you can send it again:`,
        embeds: [infoEmbed(title).setDescription(details)], ephemeral: true,
      })
    }
  }

  return defineCommand({ category: 'Bot', help: t.help, cooldown: 10, data, execute, modal, autocomplete: (ctx) => suggestProjects(ctx) })
}
