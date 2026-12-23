import { InteractionContextType, SlashCommandBuilder, type ChatInputCommandInteraction, type SlashCommandSubcommandBuilder } from 'discord.js'
import { CommandCategory, CommandScope, type CommandMeta } from '@/bot/command-types'
import { inServer } from '@/systems/shared/command'
import { changeXp, resetLevels } from '@/systems/levels/levels'
import { num } from '@/bot/helpers/embeds'
import { CommandError } from '@/bot/helpers/errors'
import { MAX_XP, xpForLevel } from '@/systems/levels/types'

export const scope = CommandScope.Global
export const category = CommandCategory.Server
export const permissions = ['ManageGuild'] as const
export const help = 'Changes the XP and level of members in this server. To see yours, use /level.'
export const subcommands: Record<string, CommandMeta> = {
  add: { help: 'Gives a member XP in this server.', example: '/xp add @user 500' },
  remove: { help: 'Takes XP away from a member.' },
  set: { help: 'Sets the XP or the level of a member.' },
  reset: { help: 'Takes away all the XP of a member.' },
}

const member = (s: SlashCommandSubcommandBuilder) => s.addUserOption((o) => o.setName('user').setDescription('Member').setRequired(true))

export const data = new SlashCommandBuilder()
  .setName('xp')
  .setDescription('Change the XP of members in this server')
  .setContexts(InteractionContextType.Guild)
  .addSubcommand((s) => member(s.setName('add').setDescription('Give a member XP')).addIntegerOption((o) => o.setName('amount').setDescription('How much').setRequired(true).setMinValue(1).setMaxValue(MAX_XP)))
  .addSubcommand((s) => member(s.setName('remove').setDescription('Take XP away from a member')).addIntegerOption((o) => o.setName('amount').setDescription('How much').setRequired(true).setMinValue(1).setMaxValue(MAX_XP)))
  .addSubcommand((s) =>
    member(s.setName('set').setDescription("Set a member's XP or level"))
      .addIntegerOption((o) => o.setName('xp').setDescription('All their XP').setMinValue(0).setMaxValue(MAX_XP))
      .addIntegerOption((o) => o.setName('level').setDescription('Their level').setMinValue(0).setMaxValue(500)),
  )
  .addSubcommand((s) => member(s.setName('reset').setDescription('Take away all XP of a member')))

export async function execute(interaction: ChatInputCommandInteraction) {
  await inServer(interaction, async (ctx, sub) => {
    const user = ctx.options.getUser('user', true)
    if (user.bot) throw new CommandError("Bots don't have levels.")
    if (sub === 'reset') {
      await resetLevels(ctx.guild, user.id)
      await ctx.editReply(`${user} starts over at level 0.`)
      return
    }
    const level = sub === 'set' ? ctx.options.getInteger('level') : null
    const amount = sub === 'set' ? (level === null ? ctx.options.getInteger('xp') : xpForLevel(level)) : ctx.options.getInteger('amount', true)
    if (amount === null) throw new CommandError('Choose the XP or the level to set.')
    const now = await changeXp(ctx.guild, user.id, sub === 'set' ? 'set' : 'add', sub === 'remove' ? -amount : amount)
    await ctx.editReply(`${user} now has ${num(now.xp)} XP, which is level ${now.level}.`)
  })
}
