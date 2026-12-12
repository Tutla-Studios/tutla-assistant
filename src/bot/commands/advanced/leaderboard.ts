import { SlashCommandBuilder, MessageFlags, type ChatInputCommandInteraction } from 'discord.js'
import { CommandCategory, CommandScope, type CommandMeta } from '@/bot/commands/types'
import { prisma } from '@/lib/prisma'
import { infoEmbed, num } from '@/bot/utils/embeds'

export const scope = CommandScope.Global
export const category = CommandCategory.Economy
export const subcommands: Record<string, CommandMeta> = {
  coins: { help: 'Shows the users with the most coins.', example: '/leaderboard coins' },
  xp: { help: 'Shows the users with the most XP.' },
}

export const data = new SlashCommandBuilder()
  .setName('leaderboard')
  .setDescription('Leaderboard')
  .addSubcommand((s) => s.setName('coins').setDescription('Coins Leaderboard'))
  .addSubcommand((s) => s.setName('xp').setDescription('XP Leaderboard'))

export async function execute(ctx: ChatInputCommandInteraction) {
  const field = ctx.options.getSubcommand() as 'coins' | 'xp'

  const top = await prisma.discordUser.findMany({ orderBy: { [field]: 'desc' }, take: 10, select: { id: true, [field]: true } })
  const me = await prisma.discordUser.findUnique({ where: { id: ctx.user.id }, select: { [field]: true } })
  const myValue = (me as Record<string, number> | null)?.[field] ?? 0
  const position = (await prisma.discordUser.count({ where: { [field]: { gt: myValue } } })) + 1

  const label = field === 'xp' ? 'XP' : 'Coins'
  const rows = top.map((row, i) => `**${i + 1}.** <@${row.id}>: ${num((row as Record<string, unknown>)[field] as number)}`)
  await ctx.reply({
    embeds: [
      infoEmbed(`${label} leaderboard`)
        .setDescription(rows.join('\n') || 'Nobody has any yet.')
        .setFooter({ text: `You are #${position} with ${num(myValue)}` }),
    ],
    flags: MessageFlags.SuppressNotifications,
    allowedMentions: { parse: [] },
  })
}
