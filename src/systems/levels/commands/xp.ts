import { type SlashCommandSubcommandBuilder } from 'discord.js'
import { defineCommand, required, serverSlash, named } from '@/bot/command'
import { inServer } from '@/systems/shared/command'
import { changeXp, resetLevels } from '@/systems/levels/levels'
import { num } from '@/bot/helpers/embeds'
import { CommandError } from '@/bot/helpers/errors'
import { MAX_XP, xpForLevel } from '@/systems/levels/types'

const member = (s: SlashCommandSubcommandBuilder) => s.addUserOption(required('user', 'Member'))

export default defineCommand({
  category: 'Server',
  scope: 'Global',
  help: 'Changes the XP and level of members in this server. To see yours, use /level.',
  permissions: ['ManageGuild'],
  subcommands: {
    add: { help: 'Gives a member XP in this server.', example: '/xp add @user 500' },
    remove: { help: 'Takes XP away from a member.' },
    set: { help: 'Sets the XP or the level of a member.' },
    reset: { help: 'Takes away all the XP of a member.' },
  },
  data: serverSlash('xp', 'Change the XP of members in this server')
    .addSubcommand((s) => member(s.setName('add').setDescription('Give a member XP')).addIntegerOption(required('amount', 'How much', { min: 1, max: MAX_XP })))
    .addSubcommand((s) => member(s.setName('remove').setDescription('Take XP away from a member')).addIntegerOption(required('amount', 'How much', { min: 1, max: MAX_XP })))
    .addSubcommand((s) =>
      member(s.setName('set').setDescription("Set a member's XP or level"))
        .addIntegerOption(named('xp', 'All their XP', { min: 0, max: MAX_XP }))
        .addIntegerOption(named('level', 'Their level', { min: 0, max: 500 })),
    )
    .addSubcommand((s) => member(s.setName('reset').setDescription('Take away all XP of a member'))),

  async execute(interaction) {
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
  },
})
