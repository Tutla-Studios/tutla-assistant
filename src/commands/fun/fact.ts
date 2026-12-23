import { SlashCommandBuilder, type ChatInputCommandInteraction } from 'discord.js'
import { CommandCategory, CommandScope } from '@/bot/command-types'
import { pick } from '@/bot/helpers/random'
import { FACTS } from './data'

export const scope = CommandScope.All
export const category = CommandCategory.Fun

export const data = new SlashCommandBuilder()
  .setName('fact')
  .setDescription('Get a random fact')

export async function execute(ctx: ChatInputCommandInteraction) {
  await ctx.reply(`Did you know? ${pick(FACTS)}`)
}
