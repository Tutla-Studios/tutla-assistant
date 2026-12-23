import { MessageFlags } from 'discord.js'
import { defineCommand, slash, named, subcommand } from '@/bot/command'
import { getAccount } from '@/systems/economy/wallet'
import { infoEmbed, num } from '@/bot/helpers/embeds'
import { NO_PINGS } from '@/bot/helpers/replies'
import { prisma } from '@/lib/database/prisma'

export default defineCommand({
  category: 'Economy',
  help: 'Your stats in Tutla Assistant itself, across every server. The levels of one server are in /level and /leaderboard.',
  subcommands: {
    xp: { help: 'Shows how much XP you, or another user, earned by using Tutla Assistant.', example: '/tutla-stats xp' },
    'leaderboard coins': { help: 'Shows the users with the most coins.' },
    'leaderboard xp': { help: 'Shows the users with the most XP.' },
  },
  data: slash('tutla-stats', 'Your stats in Tutla Assistant')
    .addSubcommand(subcommand('xp', 'Show your XP').addUserOption(named('user', 'User to check (defaults to you)')))
    .addSubcommandGroup((g) =>
      g
        .setName('leaderboard')
        .setDescription('Who has the most')
        .addSubcommand(subcommand('coins', 'Users with the most coins'))
        .addSubcommand(subcommand('xp', 'Users with the most XP')),
    ),

  async execute(ctx) {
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
      allowedMentions: NO_PINGS,
    })
  },
})
