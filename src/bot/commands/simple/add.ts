import { SlashCommandBuilder, type ChatInputCommandInteraction } from 'discord.js'
import { CommandCategory, CommandScope } from '@/bot/commands/types'
import { buildAddBotRow } from './help'

export const scope = CommandScope.All
export const category = CommandCategory.Bot
export const help = 'Gives you the links to add the bot to your account or server.'
export const skipChecks = true

export const data = new SlashCommandBuilder()
  .setName('add')
  .setDescription('Add the bot')

export async function execute(ctx: ChatInputCommandInteraction) {
  await ctx.reply({
    content: 'Use me and get to use cool tools, fun commands, music playing, economy, and more!',
    components: [buildAddBotRow()],
  })
}
