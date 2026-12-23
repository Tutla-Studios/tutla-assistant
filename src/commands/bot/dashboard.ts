import { ActionRowBuilder, ButtonBuilder, ButtonStyle, SlashCommandBuilder, type ChatInputCommandInteraction } from 'discord.js'
import { CommandCategory, CommandScope } from '@/bot/command-types'
import { accountForDiscord, AccountUnavailableError } from '@/lib/account/account'
import { serverAccess } from '@/lib/discord/servers'
import { siteUrl } from '@/lib/site/urls'
import { buildConnectRow } from '@/bot/helpers/checks'
import { CommandError } from '@/bot/helpers/errors'

export const scope = CommandScope.All
export const category = CommandCategory.Bot
export const help = "Opens the dashboard on the website. In a server you manage, it goes straight to that server's page."
export const example = '/dashboard'

export const data = new SlashCommandBuilder()
  .setName('dashboard')
  .setDescription('Open the Tutla Assistant dashboard')

export async function execute(ctx: ChatInputCommandInteraction) {
  await ctx.deferReply({ ephemeral: true })
  const account = await accountForDiscord(ctx.user.id).catch((err) => {
    if (err instanceof AccountUnavailableError) throw new CommandError("Couldn't reach the Tutla account service. Try again in a minute.")
    throw err
  })
  if (!account) {
    await ctx.editReply({
      content: 'The dashboard needs a Tutla account. Connect yours, then run `/dashboard` again.',
      components: [buildConnectRow(ctx.user.id)],
    })
    return
  }
  // Null in DMs, and in servers where only the user has me installed.
  const guild = ctx.inCachedGuild() ? ctx.guild : null
  const access = guild && (await serverAccess(guild, account))
  const link = (label: string, path: string) => new ButtonBuilder().setLabel(label).setStyle(ButtonStyle.Link).setURL(`${siteUrl()}${path}`)
  await ctx.editReply({
    content: access
      ? `Here's the dashboard of **${guild.name}**.`
      : guild
        ? "You can't change the settings of this server, but here are your own servers."
        : "Here's your dashboard, with your profile and your servers.",
    components: [
      new ActionRowBuilder<ButtonBuilder>().addComponents(
        access ? [link('Open server dashboard', `/dashboard/${guild.id}`), link('All servers', '/dashboard')] : [link('Open dashboard', '/dashboard')],
      ),
    ],
  })
}
