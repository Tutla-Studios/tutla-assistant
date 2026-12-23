import { SlashCommandBuilder, MessageFlags, type ChatInputCommandInteraction } from 'discord.js'
import { CommandCategory, CommandScope } from '@/bot/command-types'
import { infoEmbed, num } from '@/bot/helpers/embeds'
import { getAccount } from '@/systems/economy/wallet'

export const scope = CommandScope.All
export const category = CommandCategory.Economy
export const help = 'Shows how many coins you, or another user, have.'

export const data = new SlashCommandBuilder()
  .setName('coins')
  .setDescription('Gets your coins')
  .addUserOption((o) => o.setName('user').setDescription('User to check (defaults to you)'))

export async function execute(ctx: ChatInputCommandInteraction) {
  const user = ctx.options.getUser('user') ?? ctx.user
  const account = await getAccount(user.id)
  await ctx.reply({
    embeds: [infoEmbed().setAuthor({ name: user.displayName, iconURL: user.displayAvatarURL() }).setDescription(`**${num(account.coins)}** coins`)],
    flags: MessageFlags.SuppressNotifications,
  })
}
