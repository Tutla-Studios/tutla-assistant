import {
    ChannelType, PermissionFlagsBits,
    type ChatInputCommandInteraction,
    type GuildMember,
    type Message,
} from 'discord.js'
import { defineCommand, named, required, serverSlash, subcommand } from '@/bot/command'
import { hidden } from '@/bot/helpers/replies'

const HIERARCHY =
  "You cannot perform this action to the specified user because the user's role is higher than yours"

function parseDuration(input: string): number | null {
  const m = /^(\d+)\s*([smhd])$/i.exec(input.trim())
  if (!m) return null
  const unit = { s: 1_000, m: 60_000, h: 3_600_000, d: 86_400_000 }[m[2].toLowerCase() as 's' | 'm' | 'h' | 'd']
  return Number(m[1]) * unit
}

/** True if the invoker outranks the target (guild owner always does). */
function outranks(invoker: GuildMember, target: GuildMember): boolean {
  if (invoker.id === invoker.guild.ownerId) return true
  return invoker.roles.highest.comparePositionTo(target.roles.highest) > 0
}

/** The member an action is for. Says why and returns null when the user can't do that to them. */
async function targetOf(ctx: ChatInputCommandInteraction<'cached'>, option: string): Promise<GuildMember | null> {
  const target = ctx.options.getMember(option)
  if (target && outranks(ctx.member, target)) return target
  await ctx.reply(target ? HIERARCHY : hidden('That user is not in this server.'))
  return null
}

export default defineCommand({
  category: 'Server',
  scope: 'Global',
  subcommands: {
    kick: { help: 'Kicks a member. Your highest role must be above theirs.', permissions: ['KickMembers'] },
    ban: { help: 'Bans a member. Your highest role must be above theirs.', permissions: ['BanMembers'] },
    purge: { help: 'Bulk-deletes up to 100 recent messages. You can skip a user or target only one.', example: '/admin purge', permissions: ['ManageMessages'] },
    role: { help: 'Gives a member a role. Your highest role must be above theirs.', permissions: ['ManageRoles'] },
    timeout: { help: 'Times a member out for up to 28 days. Your highest role must be above theirs.', permissions: ['ModerateMembers'] },
    delete: { help: 'Deletes a channel, forum or role.', permissions: ['ManageChannels'] },
  },
  data: serverSlash('admin', 'Admin Level Commands')
    .addSubcommand(
      subcommand('kick', 'Kick a user')
        .addUserOption(required('user', 'Member to kick'))
        .addStringOption(named('reason', 'Reason')),
    )
    .addSubcommand(
      subcommand('ban', 'Ban a user')
        .addUserOption(required('user', 'Member to ban'))
        .addStringOption(named('reason', 'Reason')),
    )
    .addSubcommand(
      subcommand('purge', 'Delete messages in bulk')
        .addIntegerOption(required('amount', 'Messages to delete', { min: 1, max: 100 }))
        .addUserOption(named('skip_user', "Don't delete this user's messages"))
        .addUserOption(named('focus_user', "Only delete this user's messages"))
        .addIntegerOption(named('after', 'Only look within the latest N messages', { min: 1, max: 100 })),
    )
    .addSubcommand(
      subcommand('role', 'Give a user a role')
        .addUserOption(required('user', 'Member'))
        .addRoleOption(required('role', 'Role to add')),
    )
    .addSubcommand(
      subcommand('timeout', 'Times out the user')
        .addUserOption(required('member', 'Member'))
        .addStringOption(required('duration', 'e.g. 30s, 10m, 2h, 1d'))
        .addStringOption(named('reason', 'Reason')),
    )
    .addSubcommand(
      subcommand('delete', 'Delete something')
        .addChannelOption((o) => o.setName('text_channel').setDescription('Text channel').addChannelTypes(ChannelType.GuildText))
        .addChannelOption((o) => o.setName('voice_channel').setDescription('Voice channel').addChannelTypes(ChannelType.GuildVoice))
        .addChannelOption((o) => o.setName('forum').setDescription('Forum channel').addChannelTypes(ChannelType.GuildForum))
        .addRoleOption(named('role', 'Role')),
    ),

  async execute(ctx) {
    if (!ctx.inCachedGuild()) {
      await ctx.reply(hidden('This command only works in servers.'))
      return
    }
    const sub = ctx.options.getSubcommand()
    const botPerms = ctx.guild.members.me?.permissions

    switch (sub) {
      case 'kick':
      case 'ban': {
        const target = await targetOf(ctx, 'user')
        if (!target) return
        const reason = ctx.options.getString('reason') ?? undefined
        try {
          if (sub === 'kick') await target.kick(reason)
          else await target.ban({ reason })
          await ctx.reply(`Successfully ${sub === 'kick' ? 'kicked' : 'banned'} ${target}`)
        } catch {
          await ctx.reply(`I do not have permission to ${sub} users`)
        }
        return
      }

      case 'purge': {
        const channel = ctx.channel
        if (!channel || !('bulkDelete' in channel)) {
          return void (await ctx.reply(hidden("Can't purge messages here.")))
        }
        const amount = ctx.options.getInteger('amount', true)
        const skip = ctx.options.getUser('skip_user')
        const focus = ctx.options.getUser('focus_user')
        const after = ctx.options.getInteger('after')
        await ctx.reply(hidden(`Deleting ${amount} messages.`))

        const recent = await channel.messages.fetch({ limit: after ?? 100 })
        const toDelete = [...recent.values()]
          .filter((m: Message) => (!skip || m.author.id !== skip.id) && (!focus || m.author.id === focus.id))
          .slice(0, amount)
        const deleted = await channel.bulkDelete(toDelete, true)
        await ctx.followUp(hidden(`Deleted ${deleted.size} messages.`))
        return
      }

      case 'role': {
        const target = await targetOf(ctx, 'user')
        if (!target) return
        const role = ctx.options.getRole('role', true)
        try {
          await target.roles.add(role)
          await ctx.reply('Added roles to user')
        } catch (e) {
          await ctx.reply(`I do not have permission to add roles to members, error log:\`\`\`\n${e}\`\`\``)
        }
        return
      }

      case 'timeout': {
        const target = await targetOf(ctx, 'member')
        if (!target) return
        if (!botPerms?.has(PermissionFlagsBits.ModerateMembers)) {
          return void (await ctx.reply(hidden("I don't have permission to timeout members.")))
        }
        const duration = ctx.options.getString('duration', true)
        const ms = parseDuration(duration)
        if (ms === null) {
          return void (await ctx.reply(hidden("Invalid time format. Use 's' for seconds, 'm' for minutes, 'h' for hours, or 'd' for days.")))
        }
        if (ms > 28 * 86_400_000) return void (await ctx.reply(hidden('Timeouts can be at most 28 days.')))
        await target.timeout(ms, ctx.options.getString('reason') ?? undefined)
        await ctx.reply(`${target} has been timed out for ${duration}.`)
        return
      }

      case 'delete': {
        if (!botPerms?.has(PermissionFlagsBits.ManageChannels)) {
          return void (await ctx.reply(hidden("I don't have permission to manage channels.")))
        }
        const target =
          ctx.options.getChannel('text_channel') ??
          ctx.options.getChannel('voice_channel') ??
          ctx.options.getChannel('forum') ??
          ctx.options.getRole('role')
        if (!target) return void (await ctx.reply(hidden('Specify a parameter to delete!')))
        await target.delete()
        // The command may have been run inside the channel that was just deleted.
        await ctx.reply('Successfully deleted!').catch(() => null)
        return
      }
    }
  },
})
