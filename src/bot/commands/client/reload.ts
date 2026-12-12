import { SlashCommandBuilder, type ChatInputCommandInteraction } from 'discord.js'
import { CommandCategory, CommandScope } from '@/bot/commands/types'
import { loadQotd } from '@/bot/utils/feed'

export const scope = CommandScope.All
export const category = CommandCategory.Bot
export const help = "Refreshes the bot's cached data, such as the question of the day."
export const premium = true

export const data = new SlashCommandBuilder()
  .setName('reload')
  .setDescription('Reload the bot data')

export async function execute(ctx: ChatInputCommandInteraction) {
  // Premium/ban status is read live from the DB now; this refreshes the cached question of the day.
  await loadQotd()
  await ctx.reply({ content: 'Reloaded bot data.', ephemeral: true })
}
