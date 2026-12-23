import { InteractionContextType, PermissionFlagsBits, SlashCommandBuilder, type AutocompleteInteraction, type ChatInputCommandInteraction, type SlashCommandSubcommandBuilder } from 'discord.js'
import { CommandCategory, CommandScope, type CommandMeta } from '@/bot/command-types'
import { dashboardRow, inServer, suggest } from '@/systems/shared/command'
import { onEditorButton, onEditorModal, openEditor } from '@/systems/shared/editor'
import { userValues } from '@/systems/shared/messages'
import { deleteEmbed, listEmbeds, sendEmbed } from './embeds'
import { POSTABLE } from '@/systems/shared/input'
import { infoEmbed } from '@/bot/helpers/embeds'
import { CommandError } from '@/bot/helpers/errors'
import { embedMessage } from '@/lib/messages/message-spec'

export const scope = CommandScope.Global
export const category = CommandCategory.Server
export const permissions = ['ManageGuild'] as const
export const subcommands: Record<string, CommandMeta> = {
  create: { help: 'Opens an editor to make a message with an embed, with a live preview. Send it, or save it for later.', example: '/embed create' },
  edit: { help: 'Opens a saved embed in the editor.' },
  send: { help: 'Posts a saved embed in a channel.' },
  list: { help: "Lists this server's saved embeds." },
  delete: { help: 'Deletes a saved embed.' },
}

const which = (s: SlashCommandSubcommandBuilder) => s.addStringOption((o) => o.setName('name').setDescription('Which embed').setRequired(true).setAutocomplete(true))

export const data = new SlashCommandBuilder()
  .setName('embed')
  .setDescription('Make and send embeds')
  .setContexts(InteractionContextType.Guild)
  .addSubcommand((s) => s.setName('create').setDescription('Make an embed'))
  .addSubcommand((s) => which(s.setName('edit').setDescription('Edit a saved embed')))
  .addSubcommand((s) => which(s.setName('send').setDescription('Send a saved embed')).addChannelOption((o) => o.setName('channel').setDescription('Where to (default: here)').addChannelTypes(...POSTABLE)))
  .addSubcommand((s) => s.setName('list').setDescription('List the saved embeds'))
  .addSubcommand((s) => which(s.setName('delete').setDescription('Delete a saved embed')))

export async function autocomplete(ctx: AutocompleteInteraction) {
  if (ctx.guildId) await suggest(ctx, (await listEmbeds(ctx.guildId)).map((e) => ({ name: e.name, value: e.name })))
}

export async function execute(interaction: ChatInputCommandInteraction) {
  await inServer(interaction, async (ctx, sub) => {
    if (sub === 'create') {
      await openEditor(ctx, { type: 'embed', name: '' }, embedMessage({ title: 'New embed', description: 'Use the buttons to change it.' }))
      return
    }
    const embeds = await listEmbeds(ctx.guildId)
    if (sub === 'list') {
      await ctx.editReply({
        embeds: [infoEmbed('Saved embeds').setDescription(embeds.map((e) => `- ${e.name}`).join('\n') || 'There are none yet. Make one with `/embed create`.')],
        components: [dashboardRow(ctx.guildId, 'embeds')],
      })
      return
    }

    const name = ctx.options.getString('name', true).toLowerCase()
    const embed = embeds.find((e) => e.name.toLowerCase() === name)
    if (!embed) throw new CommandError('Pick an embed from the list.')
    if (sub === 'edit') {
      await openEditor(ctx, { type: 'embed', name: embed.name }, embed.message)
    } else if (sub === 'delete') {
      await deleteEmbed(ctx.guild, embed.id)
      await ctx.editReply(`"${embed.name}" is deleted.`)
    } else {
      const channel = ctx.options.getChannel('channel') ?? ctx.channel
      const may = channel && ctx.guild.channels.cache.get(channel.id)?.permissionsFor(ctx.member)
      if (!may?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages])) throw new CommandError("You can't send messages in that channel.")
      const url = await sendEmbed(ctx.guild, channel!.id, embed.message, { sender: { ...userValues(ctx.user, ctx.member) }, everyone: may.has(PermissionFlagsBits.MentionEveryone) })
      await ctx.editReply(`Sent: ${url}`)
    }
  })
}

export { onEditorButton as button, onEditorModal as modal }
