import { SlashCommandBuilder, type ChatInputCommandInteraction } from 'discord.js'
import { CommandCategory, CommandScope } from '@/bot/command-types'
import { clip } from '@/bot/helpers/text'
import { joshify } from './text'

export const scope = CommandScope.All
export const category = CommandCategory.Fun
export const help = 'Ruins the grammar of whatever you type.'

export const data = new SlashCommandBuilder()
  .setName('joshify')
  .setDescription('Ruin grammar')
  .addStringOption((o) => o.setName('input').setDescription('Text to ruin').setRequired(true))

export async function execute(ctx: ChatInputCommandInteraction) {
  await ctx.reply(clip(joshify(ctx.options.getString('input', true))))
}
