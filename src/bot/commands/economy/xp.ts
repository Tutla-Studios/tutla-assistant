import { SlashCommandBuilder, MessageFlags, type ChatInputCommandInteraction } from 'discord.js'
import { CommandCategory, CommandScope } from '@/bot/commands/types'
import { infoEmbed, num } from '@/bot/utils/embeds'
import { getAccount } from '@/bot/utils/economy'

export const scope = CommandScope.All
export const category = CommandCategory.Economy
export const help = 'Shows how much XP you, or another user, have.'

export const data = new SlashCommandBuilder()
  .setName('xp')
  .setDescription('Gets your XP')
  .addUserOption((o) => o.setName('user').setDescription('User to check (defaults to you)'))

export async function execute(ctx: ChatInputCommandInteraction) {
  const user = ctx.options.getUser('user') ?? ctx.user
  const account = await getAccount(user.id)
  await ctx.reply({
    embeds: [infoEmbed().setAuthor({ name: user.displayName, iconURL: user.displayAvatarURL() }).setDescription(`**${num(account.xp)}** XP`)],
    flags: MessageFlags.SuppressNotifications,
  })
}
