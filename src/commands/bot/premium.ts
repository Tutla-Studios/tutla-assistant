import { MessageFlags } from 'discord.js'
import { defineCommand, slash, named } from '@/bot/command'
import { isPremium } from '@/bot/helpers/checks'
import { infoEmbed } from '@/bot/helpers/embeds'
import { premiumUrl } from '@/lib/site/urls'

export default defineCommand({
  category: 'Bot',
  help: 'Checks whether you, or another user, have Tutla Premium.',
  skipChecks: true,
  data: slash('premium', 'Check if you have Tutla Premium').addUserOption(named('user', 'User to check (defaults to you)')),

  async execute(ctx) {
    const user = ctx.options.getUser('user') ?? ctx.user
    const content = (await isPremium(user.id))
      ? `${user} has Tutla Premium. Try out some cool premium commands!`
      : `${user} does not have Tutla Premium. Get it [here](<${premiumUrl()}>), then run \`/connect\` to link your Tutla account.`
    await ctx.reply({ embeds: [infoEmbed('Tutla Premium').setDescription(content)], flags: MessageFlags.SuppressNotifications })
  },
})
