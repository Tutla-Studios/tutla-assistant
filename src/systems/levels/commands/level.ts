import { InteractionContextType, SlashCommandBuilder, type ChatInputCommandInteraction } from 'discord.js'
import { CommandCategory, CommandScope } from '@/bot/command-types'
import { getConfig } from '@/systems/shared/config'
import { levelCard, memberLevel } from '@/systems/levels/levels'
import { CommandError } from '@/bot/helpers/errors'

export const scope = CommandScope.Global
export const category = CommandCategory.Server
export const help = 'Shows your level and rank in this server, or those of another member. Levels are set up in the dashboard.'
export const example = '/level'

export const data = new SlashCommandBuilder()
  .setName('level')
  .setDescription('Show your level in this server')
  .setContexts(InteractionContextType.Guild)
  .addUserOption((o) => o.setName('user').setDescription('Member to check (defaults to you)'))

export async function execute(ctx: ChatInputCommandInteraction) {
  if (!ctx.inCachedGuild()) throw new CommandError('This command only works in servers I have been added to.')
  if (!(await getConfig(ctx.guildId)).levels.enabled) throw new CommandError('Levels are off in this server. Someone who manages it can turn them on in the dashboard.')
  const user = ctx.options.getUser('user') ?? ctx.user
  if (user.bot) throw new CommandError("Bots don't have levels.")
  await ctx.deferReply()
  const member = ctx.options.getMember('user') ?? (user.id === ctx.user.id ? ctx.member : null)
  const card = await levelCard({ displayName: member?.displayName ?? user.displayName, avatarUrl: (member ?? user).displayAvatarURL({ extension: 'png', size: 256 }) }, await memberLevel(ctx.guildId, user.id))
  await ctx.editReply({ files: [card] })
}
