import {
    ChannelType, PermissionFlagsBits, type OverwriteResolvable,
    type SlashCommandSubcommandBuilder
} from 'discord.js'
import { defineCommand, named, required, serverSlash, subcommand } from '@/bot/command'
import { hidden } from '@/bot/helpers/replies'

function withAccessOptions(s: SlashCommandSubcommandBuilder, what: string) {
  return s
    .addStringOption(required('name', `Name of the ${what}`))
    .addStringOption(named('emoji', `Emoji to prepend to the ${what} name`))
    .addStringOption(named('separator', 'Separator between emoji and name'))
    .addRoleOption(named('see_role', `Role that can access the ${what}`))
    .addRoleOption(named('blocked_role', `Role that cannot access the ${what}`))
    .addRoleOption(named('messages_role', 'Can send messages'))
    .addRoleOption(named('no_messages_role', 'Cannot send messages'))
}

export default defineCommand({
  category: 'Server',
  scope: 'Global',
  subcommands: {
    textchannel: { help: 'Creates a text channel, with optional emoji and role access.', permissions: ['ManageChannels'] },
    category: { help: 'Creates a channel category, with optional emoji and role access.', permissions: ['ManageChannels'] },
    voicechannel: { help: 'Creates a voice channel.', permissions: ['ManageChannels'] },
    emoji: { help: 'Adds a custom emoji or sticker to the server.', permissions: ['ManageGuildExpressions'] },
  },
  data: serverSlash('create', 'Create channels')
    .addSubcommand((s) => withAccessOptions(s.setName('textchannel').setDescription('Create a text channel'), 'text channel'))
    .addSubcommand((s) => withAccessOptions(s.setName('category').setDescription('Create a category'), 'category'))
    .addSubcommand(
      subcommand('voicechannel', 'Create a voice channel')
        .addStringOption(required('name', 'Name of the channel'))
        .addStringOption(named('emoji', 'Emoji to prepend to the channel name'))
        .addStringOption(named('separator', 'Separator between emoji and name')),
    )
    .addSubcommand(
      subcommand('emoji', 'Create an emoji/sticker')
        .addStringOption(required('name', 'Name of emoji'))
        .addAttachmentOption(required('emoji', 'Emoji file'))
        .addBooleanOption(named('sticker', 'Create a sticker instead'))
        .addStringOption(named('description', 'Sticker description'))
        .addStringOption(named('sticker_emoji', 'Emoji related to the sticker')),
    ),

  async execute(ctx) {
    if (!ctx.inCachedGuild()) {
      await ctx.reply(hidden('This command only works in servers.'))
      return
    }
    const sub = ctx.options.getSubcommand()
    const botPerms = ctx.guild.members.me?.permissions

    if (sub === 'emoji') {
      if (!botPerms?.has(PermissionFlagsBits.ManageGuildExpressions)) {
        return void (await ctx.reply(hidden("I don't have permission to manage expressions.")))
      }
      const name = ctx.options.getString('name', true)
      const file = ctx.options.getAttachment('emoji', true)
      if (!ctx.options.getBoolean('sticker')) {
        const emoji = await ctx.guild.emojis.create({ name, attachment: file.url })
        await ctx.reply(`Emoji ${emoji} created.`)
        return
      }
      const description = ctx.options.getString('description')
      const stickerEmoji = ctx.options.getString('sticker_emoji')
      if (!description || !stickerEmoji) {
        await ctx.reply(
          'Sticker creation requires `description` (desc for sticker) and `sticker_emoji` (emoji related to the sticker).',
        )
        return
      }
      await ctx.guild.stickers.create({ name, file: file.url, description, tags: stickerEmoji })
      await ctx.reply('Sticker created.')
      return
    }

    if (!botPerms?.has(PermissionFlagsBits.ManageChannels)) {
      return void (await ctx.reply(hidden("I don't have permission to manage channels.")))
    }

    let name = ctx.options.getString('name', true)
    const emoji = ctx.options.getString('emoji')
    const separator = ctx.options.getString('separator') ?? '｜'

    if (sub === 'voicechannel') {
      if (emoji) name = `${emoji} ${separator} ${name}`
      const channel = await ctx.guild.channels.create({ name, type: ChannelType.GuildVoice })
      await ctx.reply(`Voice channel ${channel} created.`)
      return
    }

    if (emoji) name = `${emoji}${separator}${name}`
    await ctx.reply(hidden('Creating Channel...'))

    const overwrites: OverwriteResolvable[] = [{ id: ctx.guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] }]
    const see = ctx.options.getRole('see_role')
    const blocked = ctx.options.getRole('blocked_role')
    const canSend = ctx.options.getRole('messages_role')
    const cantSend = ctx.options.getRole('no_messages_role')
    if (see) overwrites.push({ id: see.id, allow: [PermissionFlagsBits.ViewChannel] })
    if (blocked) overwrites.push({ id: blocked.id, deny: [PermissionFlagsBits.ViewChannel] })
    if (canSend) overwrites.push({ id: canSend.id, allow: [PermissionFlagsBits.SendMessages] })
    if (cantSend) overwrites.push({ id: cantSend.id, deny: [PermissionFlagsBits.SendMessages] })

    if (sub === 'category') {
      const category = await ctx.guild.channels.create({ name, type: ChannelType.GuildCategory, permissionOverwrites: overwrites })
      await ctx.followUp(`Category ${category.name} created.`)
    } else {
      const channel = await ctx.guild.channels.create({ name, type: ChannelType.GuildText, permissionOverwrites: overwrites })
      await ctx.followUp(`Text channel ${channel} created.`)
    }
  },
})
