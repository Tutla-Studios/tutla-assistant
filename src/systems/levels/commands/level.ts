import { defineCommand, named, serverSlash } from '@/bot/command'
import { getConfig } from '@/systems/shared/config'
import { levelCard, memberLevel } from '@/systems/levels/levels'
import { CommandError } from '@/bot/helpers/errors'
import { assertInServer } from '@/systems/shared/command'

export default defineCommand({
  category: 'Server',
  scope: 'Global',
  help: 'Shows your level and rank in this server, or those of another member. Levels are set up in the dashboard.',
  example: '/level',
  data: serverSlash('level', 'Show your level in this server')
    .addUserOption(named('user', 'Member to check (defaults to you)')),

  async execute(ctx) {
    assertInServer(ctx)
    if (!(await getConfig(ctx.guildId)).levels.enabled) throw new CommandError('Levels are off in this server. Someone who manages it can turn them on in the dashboard.')
    const user = ctx.options.getUser('user') ?? ctx.user
    if (user.bot) throw new CommandError("Bots don't have levels.")
    await ctx.deferReply()
    const member = ctx.options.getMember('user') ?? (user.id === ctx.user.id ? ctx.member : null)
    const card = await levelCard({ displayName: member?.displayName ?? user.displayName, avatarUrl: (member ?? user).displayAvatarURL({ extension: 'png', size: 256 }) }, await memberLevel(ctx.guildId, user.id))
    await ctx.editReply({ files: [card] })
  },
})
