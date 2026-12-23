import { SlashCommandBuilder, MessageFlags, type ChatInputCommandInteraction } from 'discord.js'
import { CommandCategory, CommandScope } from '@/bot/command-types'
import { isPremium } from '@/bot/helpers/checks'
import { infoEmbed } from '@/bot/helpers/embeds'
import { premiumUrl } from '@/lib/site/urls'

export const scope = CommandScope.All
export const category = CommandCategory.Bot
export const help = 'Checks whether you, or another user, have Tutla Premium.'
export const skipChecks = true

export const data = new SlashCommandBuilder()
  .setName('premium')
  .setDescription('Check if you have Tutla Premium')
  .addUserOption((o) => o.setName('user').setDescription('User to check (defaults to you)'))

export async function execute(ctx: ChatInputCommandInteraction) {
  const user = ctx.options.getUser('user') ?? ctx.user
  const content = (await isPremium(user.id))
    ? `${user} has Tutla Premium. Try out some cool premium commands!`
    : `${user} does not have Tutla Premium. Get it [here](<${premiumUrl()}>), then run \`/connect\` to link your Tutla account.`
  await ctx.reply({ embeds: [infoEmbed('Tutla Premium').setDescription(content)], flags: MessageFlags.SuppressNotifications })
}
