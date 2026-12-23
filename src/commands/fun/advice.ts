import { SlashCommandBuilder, type ChatInputCommandInteraction } from 'discord.js'
import { CommandCategory, CommandScope } from '@/bot/command-types'
import { fetchJson } from '@/bot/helpers/http'

export const scope = CommandScope.All
export const category = CommandCategory.Fun

export const data = new SlashCommandBuilder()
  .setName('advice')
  .setDescription('Get random advice')

export async function execute(ctx: ChatInputCommandInteraction) {
  const { slip } = await fetchJson<{ slip: { advice: string } }>('https://api.adviceslip.com/advice')
  await ctx.reply(slip.advice)
}
