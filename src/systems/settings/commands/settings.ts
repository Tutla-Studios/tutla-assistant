import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  InteractionContextType,
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
} from 'discord.js'
import { CommandCategory, CommandScope, type CommandMeta } from '@/bot/command-types'
import { serverSettings } from '@/systems/settings'
import { SettingError } from '@/systems/settings/builder'
import { CommandError } from '@/bot/helpers/errors'
import { accountForDiscord } from '@/lib/account/account'
import { getSettings, resetSetting, saveSetting, serverAccess } from '@/lib/discord/servers'
import { siteUrl } from '@/lib/site/urls'

export const scope = CommandScope.Global
export const category = CommandCategory.Server
export const account = true
export const subcommands: Record<string, CommandMeta> = {
  view: { help: "Shows this server's Tutla Assistant settings. For server admins and the server's team." },
  reset: { help: "Clears one of this server's settings. For server admins and the server's team." },
  ...Object.fromEntries(
    serverSettings.map((s) => [s.key, { help: `${s.description} For server admins and the server's team.` }]),
  ),
}

// One subcommand per setting, built from the same definitions the dashboard uses.
export const data = serverSettings.reduce(
  (builder, setting) => builder.addSubcommand((s) => setting.toSubcommand(s)),
  new SlashCommandBuilder()
    .setName('settings')
    .setDescription("Change this server's Tutla Assistant settings")
    .setContexts(InteractionContextType.Guild)
    .addSubcommand((s) => s.setName('view').setDescription("Show this server's settings"))
    .addSubcommand((s) =>
      s
        .setName('reset')
        .setDescription('Clear a setting')
        .addStringOption((o) =>
          o
            .setName('setting')
            .setDescription('Setting to clear')
            .setRequired(true)
            .addChoices(...serverSettings.map((x) => ({ name: x.label, value: x.key }))),
        ),
    ),
)

export async function execute(ctx: ChatInputCommandInteraction) {
  if (!ctx.inCachedGuild()) throw new CommandError('This command only works in servers I have been added to.')
  await ctx.deferReply({ ephemeral: true })

  const tutla = await accountForDiscord(ctx.user.id)
  if (!tutla || !(await serverAccess(ctx.guild, tutla))) {
    throw new CommandError("You need the Manage Server permission, or to be on this server's team, to see or change its settings.")
  }

  const sub = ctx.options.getSubcommand()
  if (sub === 'view') {
    const values = await getSettings(ctx.guildId)
    await ctx.editReply({
      embeds: [
        new EmbedBuilder()
          .setTitle(`Settings for ${ctx.guild.name}`)
          .setColor(0xcdb17f)
          .addFields(
            serverSettings.map((s) => ({
              name: s.label,
              value: `${s.description}\n**${s.key in values ? s.display(values[s.key]) : 'Not set'}**`,
            })),
          ),
      ],
      components: [
        new ActionRowBuilder<ButtonBuilder>().addComponents(
          new ButtonBuilder().setLabel('Open in dashboard').setStyle(ButtonStyle.Link).setURL(`${siteUrl()}/dashboard/${ctx.guildId}`),
        ),
      ],
    })
    return
  }

  const key = sub === 'reset' ? ctx.options.getString('setting', true) : sub
  const setting = serverSettings.find((s) => s.key === key)
  if (!setting) throw new CommandError('Unknown setting.')

  if (sub === 'reset') {
    await resetSetting(ctx.guildId, key)
    await ctx.editReply(`${setting.label} cleared.`)
    return
  }
  try {
    const value = await saveSetting(ctx.guild, key, setting.fromCommand(ctx))
    await ctx.editReply(`${setting.label} set to ${setting.display(value)}.`)
  } catch (err) {
    throw err instanceof SettingError ? new CommandError(err.message) : err
  }
}
