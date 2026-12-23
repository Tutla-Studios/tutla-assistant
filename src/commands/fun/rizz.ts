import { SlashCommandBuilder, type ChatInputCommandInteraction } from 'discord.js'
import { CommandCategory, CommandScope } from '@/bot/command-types'
import { pick } from '@/bot/helpers/random'
import { rizzLines } from './scraped'

export const scope = CommandScope.All
export const category = CommandCategory.Fun
export const help = 'Delivers a random pickup line.'
export const example = '/rizz'

export const data = new SlashCommandBuilder()
  .setName('rizz')
  .setDescription('Pickup lines uwu~s')

export async function execute(ctx: ChatInputCommandInteraction) {
  await ctx.reply(pick(await rizzLines()))
}
