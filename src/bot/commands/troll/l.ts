import { SlashCommandBuilder, type ChatInputCommandInteraction } from 'discord.js'
import { CommandCategory, CommandScope } from '@/bot/commands/types'

export const scope = CommandScope.All
export const category = CommandCategory.Fun
export const help = 'Replies "lmao".'
export const skipChecks = true

export const data = new SlashCommandBuilder()
  .setName('l')
  .setDescription('LMAO')

export async function execute(ctx: ChatInputCommandInteraction) {
  await ctx.reply('lmao')
}
