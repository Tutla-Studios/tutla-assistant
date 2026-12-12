import { SlashCommandBuilder, type ChatInputCommandInteraction } from 'discord.js'
import { CommandCategory, CommandScope } from '@/bot/commands/types'
import { infoEmbed } from '@/bot/utils/embeds'
import pkg from '../../../../package.json'

export const scope = CommandScope.All
export const category = CommandCategory.Bot
export const help = 'Shows which version of the bot is running.'
export const skipChecks = true

export const data = new SlashCommandBuilder()
  .setName('version')
  .setDescription('Tutla Assistance Version')

export async function execute(ctx: ChatInputCommandInteraction) {
  await ctx.reply({ embeds: [infoEmbed('Tutla Assistance').setDescription(`Version ${pkg.version}`)] })
}
