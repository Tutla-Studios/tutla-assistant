import { InteractionContextType, SlashCommandBuilder, type AutocompleteInteraction, type ChatInputCommandInteraction, type SlashCommandSubcommandBuilder } from 'discord.js'
import { CommandCategory, CommandScope, type CommandMeta } from '@/bot/commands/types'
import { dashboardRow, inServer, pickedId, suggest } from '@/bot/server/command'
import { deleteGiveaway, endGiveaway, listGiveaways, parseDuration, rerollGiveaway, startGiveaway } from '@/bot/server/giveaways'
import { POSTABLE } from '@/bot/server/input'
import { infoEmbed, num } from '@/bot/utils/embeds'

export const scope = CommandScope.Global
export const category = CommandCategory.Server
export const permissions = ['ManageGuild'] as const
export const subcommands: Record<string, CommandMeta> = {
  start: { help: 'Starts a giveaway that members enter with a button.', example: '/giveaway start 1d 1 Nitro' },
  end: { help: 'Ends a giveaway now, and draws the winners.' },
  reroll: { help: 'Draws new winners for a giveaway that is over.' },
  list: { help: "Lists this server's giveaways." },
  delete: { help: 'Deletes a giveaway without drawing a winner.' },
}

const which = (s: SlashCommandSubcommandBuilder) => s.addStringOption((o) => o.setName('giveaway').setDescription('Which giveaway').setRequired(true).setAutocomplete(true))

export const data = new SlashCommandBuilder()
  .setName('giveaway')
  .setDescription('Give something away')
  .setContexts(InteractionContextType.Guild)
  .addSubcommand((s) =>
    s
      .setName('start')
      .setDescription('Start a giveaway')
      .addStringOption((o) => o.setName('duration').setDescription('How long it runs, like 30m, 2h or 1d 12h').setRequired(true).setMaxLength(50))
      .addIntegerOption((o) => o.setName('winners').setDescription('How many people win').setRequired(true).setMinValue(1).setMaxValue(20))
      .addStringOption((o) => o.setName('prize').setDescription('What they win').setRequired(true).setMaxLength(200))
      .addChannelOption((o) => o.setName('channel').setDescription('Where to post it (defaults to here)').addChannelTypes(...POSTABLE))
      .addStringOption((o) => o.setName('description').setDescription('More about it').setMaxLength(1500))
      .addRoleOption((o) => o.setName('role').setDescription('Role members need to enter')),
  )
  .addSubcommand((s) => which(s.setName('end').setDescription('End a giveaway now')))
  .addSubcommand((s) => which(s.setName('reroll').setDescription('Draw new winners')).addIntegerOption((o) => o.setName('winners').setDescription('How many (default 1)').setMinValue(1).setMaxValue(20)))
  .addSubcommand((s) => s.setName('list').setDescription('List the giveaways'))
  .addSubcommand((s) => which(s.setName('delete').setDescription('Delete a giveaway without a winner')))

export async function autocomplete(ctx: AutocompleteInteraction) {
  // These aren't checked before the command runs, and giveaways can be in channels not everyone sees.
  if (!ctx.inCachedGuild() || !ctx.memberPermissions.has('ManageGuild')) return ctx.respond([])
  const sub = ctx.options.getSubcommand()
  const all = (await listGiveaways(ctx.guild)).filter((g) => sub === 'delete' || !!g.endedAt === (sub === 'reroll'))
  await suggest(ctx, all.map((g) => ({ name: `${g.prize.slice(0, 60)} (#${ctx.guild.channels.cache.get(g.channelId)?.name ?? 'deleted channel'}, ${num(g.entries)} entries)`, value: String(g.id) })))
}

export async function execute(interaction: ChatInputCommandInteraction) {
  await inServer(interaction, async (ctx, sub) => {
    const o = ctx.options
    switch (sub) {
      case 'start': {
        const g = await startGiveaway(
          ctx.guild,
          {
            channelId: o.getChannel('channel')?.id ?? ctx.channelId,
            minutes: parseDuration(o.getString('duration', true)),
            winners: o.getInteger('winners', true),
            prize: o.getString('prize', true),
            description: o.getString('description')?.replaceAll('\\n', '\n'),
            requiredRoleIds: o.getRole('role') ? [o.getRole('role', true).id] : [],
          },
          { id: ctx.user.id, name: ctx.member.displayName },
        )
        await ctx.editReply(`The giveaway is on: https://discord.com/channels/${ctx.guildId}/${g.channelId}/${g.messageId}`)
        return
      }
      case 'list': {
        const all = await listGiveaways(ctx.guild)
        const unix = (iso: string) => `<t:${Math.floor(Date.parse(iso) / 1000)}:R>`
        const lines = all.slice(0, 15).map((g) => `${g.endedAt ? '▪️' : '🎉'} ${g.url ? `[${g.prize}](${g.url})` : g.prize}, ${num(g.entries)} entries, ${g.endedAt ? `ended ${unix(g.endedAt)}` : `ends ${unix(g.endsAt)}`}`)
        await ctx.editReply({ embeds: [infoEmbed('Giveaways').setDescription(lines.join('\n').slice(0, 4000) || 'There are none yet. Start one with `/giveaway start`.')], components: [dashboardRow(ctx.guildId, 'giveaways')] })
        return
      }
      case 'end':
        await endGiveaway(ctx.guild, pickedId(ctx, 'giveaway'))
        await ctx.editReply('The giveaway is over, and the winners are posted.')
        return
      case 'reroll': {
        const won = await rerollGiveaway(ctx.guild, pickedId(ctx, 'giveaway'), o.getInteger('winners') ?? 1)
        await ctx.editReply({ content: `New winner${won.length === 1 ? '' : 's'}: ${won.map((id) => `<@${id}>`).join(', ')}`, allowedMentions: { parse: [] } })
        return
      }
      case 'delete':
        await deleteGiveaway(ctx.guild, pickedId(ctx, 'giveaway'))
        await ctx.editReply('The giveaway is deleted.')
    }
  })
}
