import { MessageFlags, SlashCommandBuilder, type ChatInputCommandInteraction } from 'discord.js'
import { CommandCategory, CommandScope, type CommandMeta } from '@/bot/command-types'
import { getAccount } from '@/systems/economy/wallet'
import { infoEmbed, num } from '@/bot/helpers/embeds'
import { prisma } from '@/lib/database/prisma'

export const scope = CommandScope.All
export const category = CommandCategory.Economy
export const help = 'Your stats in Tutla Assistant itself, across every server. The levels of one server are in /level and /leaderboard.'
export const subcommands: Record<string, CommandMeta> = {
  xp: { help: 'Shows how much XP you, or another user, earned by using Tutla Assistant.', example: '/tutla-stats xp' },
  'leaderboard coins': { help: 'Shows the users with the most coins.' },
  'leaderboard xp': { help: 'Shows the users with the most XP.' },
}

export const data = new SlashCommandBuilder()
  .setName('tutla-stats')
  .setDescription('Your stats in Tutla Assistant')
  .addSubcommand((s) => s.setName('xp').setDescription('Show your XP').addUserOption((o) => o.setName('user').setDescription('User to check (defaults to you)')))
  .addSubcommandGroup((g) =>
    g
      .setName('leaderboard')
      .setDescription('Who has the most')
      .addSubcommand((s) => s.setName('coins').setDescription('Users with the most coins'))
      .addSubcommand((s) => s.setName('xp').setDescription('Users with the most XP')),
  )

export async function execute(ctx: ChatInputCommandInteraction) {
  if (!ctx.options.getSubcommandGroup(false)) {
    const user = ctx.options.getUser('user') ?? ctx.user
    const { xp } = await getAccount(user.id)
    await ctx.reply({ embeds: [infoEmbed().setAuthor({ name: user.displayName, iconURL: user.displayAvatarURL() }).setDescription(`**${num(xp)}** XP`)], flags: MessageFlags.SuppressNotifications })
    return
  }
  const field = ctx.options.getSubcommand() === 'xp' ? 'xp' : 'coins'
  const [top, me] = await Promise.all([prisma.discordUser.findMany({ orderBy: { [field]: 'desc' }, take: 10, select: { id: true, coins: true, xp: true } }), getAccount(ctx.user.id)])
  const position = (await prisma.discordUser.count({ where: { [field]: { gt: me[field] } } })) + 1
  await ctx.reply({
    embeds: [
      infoEmbed(`${field === 'xp' ? 'XP' : 'Coins'} leaderboard`)
        .setDescription(top.map((row, i) => `**${i + 1}.** <@${row.id}>: ${num(row[field])}`).join('\n') || 'Nobody has any yet.')
        .setFooter({ text: `You are #${position} with ${num(me[field])}` }),
    ],
    flags: MessageFlags.SuppressNotifications,
    allowedMentions: { parse: [] },
  })
}
