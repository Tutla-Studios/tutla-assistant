import { type SlashCommandSubcommandBuilder } from 'discord.js'
import { defineCommand, named, required, serverSlash, subcommand } from '@/bot/command'
import { dashboardRow, inServer, pickedId, suggest, given } from '@/systems/shared/command'
import { getConfig } from '@/systems/shared/config'
import { openEditor } from '@/systems/shared/editor'
import { deleteStarboard, saveStarboard } from './save'
import { POSTABLE } from '@/systems/shared/input'
import { field, infoEmbed } from '@/bot/helpers/embeds'
import { CommandError } from '@/bot/helpers/errors'

const which = (s: SlashCommandSubcommandBuilder) => s.addStringOption((o) => o.setName('starboard').setDescription('Which starboard').setRequired(true).setAutocomplete(true))

const settings = (s: SlashCommandSubcommandBuilder) =>
  s
    .addIntegerOption(named('reactions', 'How many reactions a message needs (default 3)', { min: 1, max: 1000 }))
    .addStringOption((o) =>
      o.setName('mode').setDescription('What to make (default board)').addChoices({ name: 'Board: one message with the top messages', value: 'board' }, { name: 'Log: a message for each one', value: 'log' }),
    )
    .addIntegerOption(named('size', 'How many messages a board shows (default 3)', { min: 1, max: 10 }))
    .addBooleanOption(named('self_star', "Count the reaction of the message's own author (default no)"))
    .addStringOption((o) => o.setName('entry').setDescription('Board: the text for each message, with variables').setMaxLength(1000))

export default defineCommand({
  category: 'Server',
  scope: 'Global',
  permissions: ['ManageGuild'],
  subcommands: {
    create: { help: 'Makes a starboard: one message that always shows the messages with the most of a reaction, or a channel where each of them is posted.', example: '/starboard create #starboard ⭐' },
    edit: { help: 'Changes the channel, reaction, number of reactions or size of a starboard.' },
    message: { help: 'Opens the editor for the message of a starboard.' },
    list: { help: "Lists this server's starboards." },
    delete: { help: 'Deletes a starboard.' },
  },
  data: serverSlash('starboard', 'Show off the best messages')
    .addSubcommand((s) =>
      settings(
        s
          .setName('create')
          .setDescription('Make a starboard')
          .addChannelOption((o) => o.setName('channel').setDescription('Where it goes').setRequired(true).addChannelTypes(...POSTABLE))
          .addStringOption(required('emoji', 'The reaction to count, like ⭐')),
      ),
    )
    .addSubcommand((s) =>
      settings(
        which(s.setName('edit').setDescription('Change a starboard'))
          .addChannelOption((o) => o.setName('channel').setDescription('Where it goes').addChannelTypes(...POSTABLE))
          .addStringOption(named('emoji', 'The reaction to count. Changing it starts over'))
          .addBooleanOption(named('enabled', 'Turn it on or off')),
      ),
    )
    .addSubcommand((s) => which(s.setName('message').setDescription("Edit a starboard's message")))
    .addSubcommand(subcommand('list', 'List the starboards'))
    .addSubcommand((s) => which(s.setName('delete').setDescription('Delete a starboard'))),

  async execute(interaction) {
    await inServer(interaction, async (ctx, sub) => {
      const o = ctx.options
      if (sub === 'list') {
        const { starboards } = await getConfig(ctx.guildId)
        await ctx.editReply({
          embeds: [
            infoEmbed('Starboards')
              .setDescription(starboards.length ? null : 'There are none yet. Make one with `/starboard create`.')
              .addFields(starboards.map((s) => field(`${s.mode === 'board' ? `Board of ${s.size}` : 'Log'}${s.enabled ? '' : ' (off)'}`, `${s.emoji} ${s.threshold} or more, in <#${s.channelId}>`))),
          ],
          components: [dashboardRow(ctx.guildId, 'starboards')],
        })
        return
      }

      const change = given({
        channelId: o.getChannel('channel')?.id,
        emoji: o.getString('emoji'),
        threshold: o.getInteger('reactions'),
        mode: o.getString('mode'),
        size: o.getInteger('size'),
        selfStar: o.getBoolean('self_star'),
        entry: o.getString('entry')?.replaceAll('\\n', '\n'),
        enabled: sub === 'edit' ? o.getBoolean('enabled') : undefined,
      })

      if (sub === 'create') {
        const s = await saveStarboard(ctx.guild, null, change)
        await ctx.editReply(`Done. Messages with ${s.threshold} ${s.emoji} ${s.mode === 'board' ? `go on the board in <#${s.channelId}>, which shows the top ${s.size}` : `are posted in <#${s.channelId}>`}. Change how it looks with \`/starboard message\`.`)
        return
      }

      const id = pickedId(ctx, 'starboard')
      const board = (await getConfig(ctx.guildId)).starboards.find((s) => s.id === id)
      if (!board) throw new CommandError('Pick a starboard from the list.')
      if (sub === 'delete') {
        await deleteStarboard(ctx.guild, id)
        await ctx.editReply('The starboard is deleted.')
      } else if (sub === 'message') {
        await openEditor(ctx, { type: 'starboard', id, mode: board.mode }, board.message)
      } else {
        if (!Object.keys(change).length) throw new CommandError('Choose something to change.')
        await saveStarboard(ctx.guild, id, change)
        await ctx.editReply('The starboard is updated.')
      }
    })
  },

  async autocomplete(ctx) {
    if (!ctx.guildId) return
    const { starboards } = await getConfig(ctx.guildId)
    await suggest(
      ctx,
      starboards.map((s) => ({ name: `${s.emoji.replace(/<a?(:\w+:)\d+>/, '$1')} ${s.threshold}+ in #${ctx.guild?.channels.cache.get(s.channelId)?.name ?? 'deleted channel'} (${s.mode})`, value: String(s.id) })),
    )
  },
})
