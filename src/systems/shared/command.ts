/** Shared by the commands that set up a server's features. */
import { ActionRowBuilder, ButtonBuilder, ButtonStyle, type AutocompleteInteraction, type ChatInputCommandInteraction } from 'discord.js'
import { SettingError } from '@/systems/settings/builder'
import { CommandError } from '@/bot/helpers/errors'
import { siteUrl } from '@/lib/site/urls'

export type ServerCommand = ChatInputCommandInteraction<'cached'>

/** Run a subcommand with a private answer, and show the user what they can fix. */
export async function inServer(ctx: ChatInputCommandInteraction, run: (ctx: ServerCommand, sub: string) => Promise<unknown>): Promise<void> {
  if (!ctx.inCachedGuild()) throw new CommandError('This command only works in servers I have been added to.')
  await ctx.deferReply({ ephemeral: true })
  try {
    await run(ctx, ctx.options.getSubcommand())
  } catch (err) {
    throw err instanceof SettingError ? new CommandError(err.message) : err
  }
}

export const dashboardRow = (guildId: string, tab: string) =>
  new ActionRowBuilder<ButtonBuilder>().addComponents(new ButtonBuilder().setLabel('Open in dashboard').setStyle(ButtonStyle.Link).setURL(`${siteUrl()}/dashboard/${guildId}?tab=${tab}`))

/** Suggest from a list of things that have a name. */
export async function suggest(ctx: AutocompleteInteraction, items: { name: string; value: string }[]): Promise<void> {
  const typed = ctx.options.getFocused().toLowerCase()
  await ctx.respond(
    items
      .filter((x) => x.name.toLowerCase().includes(typed))
      .slice(0, 25)
      .map((x) => ({ name: x.name.slice(0, 100), value: x.value })),
  )
}

/** The number behind a suggestion. Someone may also type one themselves, or anything else. */
export const pickedId = (ctx: ChatInputCommandInteraction, option: string) => {
  const id = Number(ctx.options.getString(option, true))
  return Number.isInteger(id) ? id : -1
}
