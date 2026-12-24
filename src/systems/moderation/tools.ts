import { ChannelType, PermissionFlagsBits, type ChatInputCommandInteraction, type GuildMember, type Message, type SlashCommandSubcommandsOnlyBuilder } from 'discord.js'
import { named, required, subcommand, type CommandMeta } from '@/bot/command'
import { hidden } from '@/bot/helpers/replies'

const HIERARCHY =
  "You cannot perform this action to the specified user because the user's role is higher than yours"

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

/**
 * Server tools that are no moderation cases: purge, role and delete. They are subcommands of /mod, which
 * took over from /admin; its kick, ban and timeout became /mod kick, ban and mute, which keep cases.
 */
export const TOOL_META: Record<'purge' | 'role' | 'delete', CommandMeta> = {
    purge: { help: 'Bulk-deletes up to 100 recent messages. You can skip a user or target only one.', example: '/mod purge', permissions: ['ManageMessages'] },
    role: { help: 'Gives a member a role. Your highest role must be above theirs.', permissions: ['ManageRoles'] },
    delete: { help: 'Deletes a channel, forum or role.', permissions: ['ManageChannels'] },
}

export const addTools = <T extends SlashCommandSubcommandsOnlyBuilder>(builder: T): T => builder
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
      subcommand('delete', 'Delete something')
        .addChannelOption((o) => o.setName('text_channel').setDescription('Text channel').addChannelTypes(ChannelType.GuildText))
        .addChannelOption((o) => o.setName('voice_channel').setDescription('Voice channel').addChannelTypes(ChannelType.GuildVoice))
        .addChannelOption((o) => o.setName('forum').setDescription('Forum channel').addChannelTypes(ChannelType.GuildForum))
        .addRoleOption(named('role', 'Role')),
    ) as T

export async function runTool(ctx: ChatInputCommandInteraction<'cached'>, sub: string): Promise<void> {
    const botPerms = ctx.guild.members.me?.permissions

    switch (sub) {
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
}
