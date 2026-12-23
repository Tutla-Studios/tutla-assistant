import { SlashCommandBuilder, type ChatInputCommandInteraction } from 'discord.js'
import { CommandCategory, CommandScope } from '@/bot/command-types'
import { prisma } from '@/lib/database/prisma'
import { clip } from '@/bot/helpers/text'
import { infoEmbed } from '@/bot/helpers/embeds'

export const scope = CommandScope.All
export const category = CommandCategory.Bot
export const help = 'Shows what changed in recent versions of the bot.'
export const skipChecks = true

export const data = new SlashCommandBuilder()
  .setName('changelog')
  .setDescription("What's new?")

export async function execute(ctx: ChatInputCommandInteraction) {
  const entry = await prisma.changelogEntry.findFirst({ orderBy: { id: 'desc' } })
  await ctx.reply({ embeds: [infoEmbed(entry ? `What's new in ${entry.version}` : "What's new").setDescription(entry ? clip(entry.body, 4096) : 'No release notes yet.')] })
}
