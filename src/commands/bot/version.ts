import { defineCommand, slash } from '@/bot/command'
import { infoEmbed } from '@/bot/helpers/embeds'
import pkg from '../../../package.json'

export default defineCommand({
  category: 'Bot',
  help: 'Shows which version of the bot is running.',
  skipChecks: true,
  data: slash('version', 'Tutla Assistance Version'),

  async execute(ctx) {
    await ctx.reply({ embeds: [infoEmbed('Tutla Assistance').setDescription(`Version ${pkg.version}`)] })
  },
})
