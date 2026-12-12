import { SlashCommandBuilder, type ChatInputCommandInteraction } from 'discord.js'
import { CommandCategory, CommandScope } from '@/bot/commands/types'

export const scope = CommandScope.All
export const category = CommandCategory.Bot
export const help = 'Checks whether the bot is online and responding.'

export const data = new SlashCommandBuilder()
  .setName('ping')
  .setDescription('Check if the bot is alive')
  

export async function execute(interaction: ChatInputCommandInteraction) {
  const latency = Date.now() - interaction.createdTimestamp
  await interaction.reply(`Pong! \`${latency}ms\``)
}
