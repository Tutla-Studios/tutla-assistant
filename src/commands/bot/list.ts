import { SlashCommandBuilder, type ChatInputCommandInteraction } from 'discord.js'
import { CommandCategory, CommandScope, commandMeta, type CommandMeta } from '@/bot/command-types'
import { prisma } from '@/lib/database/prisma'
import { ASSISTANT_PREMIUM_ENTITLEMENT } from '@/lib/account/premium'
import { commands } from '@/bot/commands'
import { clip } from '@/bot/helpers/text'
import { FONTS } from '@/bot/helpers/images'

export const scope = CommandScope.All
export const category = CommandCategory.Bot
export const subcommands: Record<string, CommandMeta> = {
  premium_users: { help: 'Lists everyone who has Tutla Premium.' },
  premium_commands: { help: 'Lists the commands that need Tutla Premium.' },
  mods: { help: "Lists the bot's installed mods (plugins)." },
  fonts: { help: 'Lists the fonts you can use with /studio add text.' },
}

export const data = new SlashCommandBuilder()
  .setName('list')
  .setDescription('List command')
  .addSubcommand((s) => s.setName('premium_users').setDescription('List all premium users'))
  .addSubcommand((s) => s.setName('premium_commands').setDescription('List all premium commands'))
  .addSubcommand((s) => s.setName('mods').setDescription('List all mods'))
  .addSubcommand((s) => s.setName('fonts').setDescription('List all fonts'))

interface RawCommand {
  name: string
  description: string
  options?: { type: number; name: string; description: string; options?: { type: number; name: string; description: string }[] }[]
}

function premiumCommands(): string {
  const lines: string[] = []
  for (const cmd of commands.values()) {
    const json = cmd.data.toJSON() as RawCommand
    if (cmd.premium) lines.push(`${json.name}: ${json.description}`)
    const subs = (json.options ?? []).flatMap((o) => (o.type === 2 ? (o.options ?? []).map((s) => ({ ...s, name: `${o.name} ${s.name}` })) : [o]))
    for (const sub of subs) {
      if (sub.type === 1 && commandMeta(cmd, sub.name).premium && !cmd.premium) lines.push(`${json.name} ${sub.name}: ${sub.description}`)
    }
  }
  return lines.join('\n')
}

export async function execute(ctx: ChatInputCommandInteraction) {
  switch (ctx.options.getSubcommand()) {
    case 'premium_users': {
      const [given, linked] = await Promise.all([
        prisma.discordUser.findMany({ where: { premium: true }, select: { id: true } }),
        prisma.tutlaAccount.findMany({
          where: { discordId: { not: null }, OR: [{ premiumTier: { gt: 0 } }, { entitlements: { has: ASSISTANT_PREMIUM_ENTITLEMENT } }] },
          select: { discordId: true },
        }),
      ])
      const ids = [...new Set([...given.map((u) => u.id), ...linked.map((a) => a.discordId)])]
      const body = ids.length ? ids.map((id) => `- <@${id}>`).join('\n') : 'None yet.'
      await ctx.reply({ content: clip(`__Premium Users__\n${body}`), ephemeral: true, allowedMentions: { parse: [] } })
      return
    }
    case 'premium_commands':
      await ctx.reply(clip(`\`\`\`yaml\nPremium Commands:\n${premiumCommands()}\`\`\``))
      return
    case 'mods':
      // Message-event mods (mods/ on main) haven't been ported to v3 yet.
      await ctx.reply('Mods:\n```yaml\n- None installed\n```')
      return
    case 'fonts':
      await ctx.reply(`Fonts:\n\`\`\`yaml\n${FONTS.map((f) => `- ${f}`).join('\n')}\n\`\`\``)
      return
  }
}
