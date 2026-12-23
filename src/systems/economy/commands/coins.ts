import { MessageFlags } from 'discord.js'
import { defineCommand, slash, named } from '@/bot/command'
import { infoEmbed, num } from '@/bot/helpers/embeds'
import { getAccount } from '@/systems/economy/wallet'

export default defineCommand({
  category: 'Economy',
  help: 'Shows how many coins you, or another user, have.',
  data: slash('coins', 'Gets your coins').addUserOption(named('user', 'User to check (defaults to you)')),

  async execute(ctx) {
    const user = ctx.options.getUser('user') ?? ctx.user
    const account = await getAccount(user.id)
    await ctx.reply({
      embeds: [infoEmbed().setAuthor({ name: user.displayName, iconURL: user.displayAvatarURL() }).setDescription(`**${num(account.coins)}** coins`)],
      flags: MessageFlags.SuppressNotifications,
    })
  },
})
