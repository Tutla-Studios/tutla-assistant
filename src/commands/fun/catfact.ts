import { SlashCommandBuilder, type ChatInputCommandInteraction } from 'discord.js'
import { CommandCategory, CommandScope } from '@/bot/command-types'
import { fetchJson } from '@/bot/helpers/http'

export const scope = CommandScope.All
export const category = CommandCategory.Fun

export const data = new SlashCommandBuilder()
  .setName('catfact')
  .setDescription('Get a random cat fact')

export async function execute(ctx: ChatInputCommandInteraction) {
  const { fact } = await fetchJson<{ fact: string }>('https://catfact.ninja/fact')
  await ctx.reply(fact)
}
