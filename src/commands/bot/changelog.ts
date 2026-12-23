import { defineCommand, slash } from '@/bot/command'
import { prisma } from '@/lib/database/prisma'
import { clip } from '@/bot/helpers/text'
import { infoEmbed } from '@/bot/helpers/embeds'

export default defineCommand({
  category: 'Bot',
  help: 'Shows what changed in recent versions of the bot.',
  skipChecks: true,
  data: slash('changelog', "What's new?"),

  async execute(ctx) {
    const entry = await prisma.changelogEntry.findFirst({ orderBy: { id: 'desc' } })
    await ctx.reply({ embeds: [infoEmbed(entry ? `What's new in ${entry.version}` : "What's new").setDescription(entry ? clip(entry.body, 4096) : 'No release notes yet.')] })
  },
})
