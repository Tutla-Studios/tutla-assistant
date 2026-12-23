/** Shared by the commands that set up a server's features. */
import { type AutocompleteInteraction, type ChatInputCommandInteraction } from 'discord.js'
import { CommandError } from '@/bot/helpers/errors'
import { linkButton, row } from '@/bot/helpers/replies'
import { siteUrl } from '@/lib/site/urls'

export type ServerCommand = ChatInputCommandInteraction<'cached'>

export function assertInServer(ctx: ChatInputCommandInteraction): asserts ctx is ServerCommand {
  if (!ctx.inCachedGuild()) throw new CommandError('This command only works in servers I have been added to.')
}

/** Run a subcommand with a private answer. */
export async function inServer(ctx: ChatInputCommandInteraction, run: (ctx: ServerCommand, sub: string) => Promise<unknown>): Promise<void> {
  assertInServer(ctx)
  await ctx.deferReply({ ephemeral: true })
  await run(ctx, ctx.options.getSubcommand())
}

export const dashboardRow = (guildId: string, tab?: string) =>
  row(linkButton('Open in dashboard', `${siteUrl()}/dashboard/${guildId}${tab ? `?tab=${tab}` : ''}`))

/** Only what was filled in. */
export const given = <T extends object>(options: T) =>
  Object.fromEntries(Object.entries(options).filter(([, v]) => v !== null && v !== undefined))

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
