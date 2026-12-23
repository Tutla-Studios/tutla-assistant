import { ActionRowBuilder, ButtonBuilder, ButtonStyle, InteractionContextType, SlashCommandBuilder, type ButtonInteraction, type ChatInputCommandInteraction, type Guild } from 'discord.js'
import { CommandCategory, CommandScope } from '@/bot/command-types'
import { getConfig } from '@/systems/shared/config'
import { leaderboard, memberLevel } from '@/systems/levels/levels'
import { infoEmbed, num } from '@/bot/helpers/embeds'
import { CommandError } from '@/bot/helpers/errors'

export const scope = CommandScope.Global
export const category = CommandCategory.Server
export const help = 'Shows the members of this server with the highest level. For coins and XP in Tutla Assistant itself, use /tutla-stats leaderboard.'
export const example = '/leaderboard'

export const data = new SlashCommandBuilder()
  .setName('leaderboard')
  .setDescription('Members with the highest level in this server')
  .setContexts(InteractionContextType.Guild)

const PER_PAGE = 10

async function show(guild: Guild, userId: string, page: number) {
  const [{ rows, total }, me] = await Promise.all([leaderboard(guild, page, PER_PAGE), memberLevel(guild.id, userId)])
  const pages = Math.max(1, Math.ceil(total / PER_PAGE))
  const go = (label: string, to: number) => new ButtonBuilder().setCustomId(`leaderboard:${to}`).setLabel(label).setStyle(ButtonStyle.Secondary).setDisabled(to < 0 || to >= pages)
  return {
    embeds: [
      infoEmbed(`Levels in ${guild.name}`)
        .setDescription(rows.map((r, i) => `**${page * PER_PAGE + i + 1}.** <@${r.userId}>: level **${r.level}** (${num(r.xp)} XP)`).join('\n') || 'Nobody has any XP yet.')
        .setFooter({ text: `Page ${page + 1} of ${pages} · ${me.xp ? `you are #${me.rank}, level ${me.level}` : 'you have no XP yet'}` }),
    ],
    components: pages > 1 ? [new ActionRowBuilder<ButtonBuilder>().addComponents(go('Previous', page - 1), go('Next', page + 1))] : [],
    allowedMentions: { parse: [] },
  }
}

export async function execute(ctx: ChatInputCommandInteraction) {
  if (!ctx.inCachedGuild()) throw new CommandError('This command only works in servers I have been added to.')
  if (!(await getConfig(ctx.guildId)).levels.enabled) throw new CommandError('Levels are off in this server. Someone who manages it can turn them on in the dashboard.')
  await ctx.deferReply()
  await ctx.editReply(await show(ctx.guild, ctx.user.id, 0))
}

export async function button(i: ButtonInteraction) {
  if (!i.inCachedGuild()) return
  await i.deferUpdate()
  await i.editReply(await show(i.guild, i.user.id, Math.max(0, Number(i.customId.split(':')[1]) || 0)))
}
