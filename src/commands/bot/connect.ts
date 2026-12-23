import { ActionRowBuilder, ButtonBuilder, ButtonStyle, SlashCommandBuilder, type ChatInputCommandInteraction } from 'discord.js'
import { CommandCategory, CommandScope } from '@/bot/command-types'
import { accountForDiscord, AccountUnavailableError } from '@/lib/account/account'
import { siteUrl } from '@/lib/site/urls'
import { buildConnectRow } from '@/bot/helpers/checks'
import { CommandError } from '@/bot/helpers/errors'

export const scope = CommandScope.All
export const category = CommandCategory.Bot
export const help = 'Connects your Discord account to your Tutla account, which some commands and the server dashboard need. Run it again to check or refresh the connection.'
export const example = '/connect'
export const skipChecks = true
export const cooldown = 5

export const data = new SlashCommandBuilder()
  .setName('connect')
  .setDescription('Connect your Tutla account')

export async function execute(ctx: ChatInputCommandInteraction) {
  await ctx.deferReply({ ephemeral: true })
  const account = await accountForDiscord(ctx.user.id, { fresh: true }).catch((err) => {
    if (err instanceof AccountUnavailableError) throw new CommandError("Couldn't reach the Tutla account service. Try again in a minute.")
    throw err
  })
  if (!account) {
    await ctx.editReply({
      content: 'Sign in to your Tutla account and connect this Discord account to it. It takes a minute, and you only do it once.',
      components: [buildConnectRow(ctx.user.id)],
    })
    return
  }
  await ctx.editReply({
    content: `You're connected to the Tutla account **${account.name}** (@${account.username}).`,
    components: [
      new ActionRowBuilder<ButtonBuilder>().addComponents(
        new ButtonBuilder().setLabel('Open dashboard').setStyle(ButtonStyle.Link).setURL(`${siteUrl()}/dashboard`),
      ),
    ],
  })
}
