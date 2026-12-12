import { SlashCommandBuilder, type ChatInputCommandInteraction } from 'discord.js'
import { CommandCategory, CommandScope } from '@/bot/commands/types'
import { pick } from '@/bot/utils/http'
import { NPC_PHRASES } from './data'

export const scope = CommandScope.All
export const category = CommandCategory.Fun
export const help = 'Posts a random comeback for people acting like NPCs.'

export const data = new SlashCommandBuilder()
  .setName('antinpc')
  .setDescription('Deal with NPCs')

export async function execute(ctx: ChatInputCommandInteraction) {
  await ctx.reply(pick(NPC_PHRASES))
}
