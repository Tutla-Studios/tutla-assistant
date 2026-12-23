import { type SlashCommandSubcommandBuilder } from 'discord.js'
import { defineCommand, named, serverSlash, subcommand } from '@/bot/command'
import { dashboardRow, inServer, pickedId, suggest, given } from '@/systems/shared/command'
import { getConfig } from '@/systems/shared/config'
import { openEditor } from '@/systems/shared/editor'
import { deleteAutoResponse, MAX_TRIGGER, saveAutoResponse } from './save'
import { infoEmbed } from '@/bot/helpers/embeds'
import { CommandError } from '@/bot/helpers/errors'
import { clip } from '@/bot/helpers/text'
import { textMessage } from '@/lib/messages/message-spec'

const which = (s: SlashCommandSubcommandBuilder) => s.addStringOption((o) => o.setName('response').setDescription('Which auto response').setRequired(true).setAutocomplete(true))

const MATCH_LABELS = { contains: 'Anywhere in the message', word: 'As a whole word', starts: 'At the start of the message', exact: 'The whole message', regex: 'A regex, like order #?(\\d+)' }

/** Code, so Discord doesn't read the * and \ of a regex as markdown. */
const code = (trigger: string) => `\`${trigger.replaceAll('`', "'")}\``

const settings = (s: SlashCommandSubcommandBuilder) =>
  s
    .addStringOption((o) => o.setName('match').setDescription('How the trigger is matched').addChoices(...Object.entries(MATCH_LABELS).map(([value, name]) => ({ name, value }))))
    .addBooleanOption(named('reply', 'Answer as a reply (default yes)'))
    .addBooleanOption(named('delete_trigger', 'Delete the message that was answered (default no)'))
    .addIntegerOption(named('cooldown', 'Seconds before it answers again in the same channel', { min: 0, max: 86_400 }))

export default defineCommand({
  category: 'Server',
  scope: 'Global',
  permissions: ['ManageGuild'],
  subcommands: {
    add: { help: 'Makes the bot answer messages that have a certain text in them, or that match a regex.', example: '/autoresponder add hello Hi ${user.name}!' },
    edit: { help: 'Changes when and how an auto response answers.' },
    message: { help: 'Opens the editor for the answer, where it can also get an embed.' },
    list: { help: "Lists this server's auto responses." },
    delete: { help: 'Deletes an auto response.' },
  },
  data: serverSlash('autoresponder', 'Answer messages automatically')
    .addSubcommand((s) =>
      settings(
        s
          .setName('add')
          .setDescription('Add an auto response')
          .addStringOption((o) => o.setName('trigger').setDescription('What to answer to').setRequired(true).setMaxLength(MAX_TRIGGER))
          .addStringOption((o) => o.setName('response').setDescription('What to say. Can have variables, like ${user.name}').setRequired(true).setMaxLength(2000)),
      ),
    )
    .addSubcommand((s) =>
      settings(
        which(s.setName('edit').setDescription('Change an auto response'))
          .addStringOption((o) => o.setName('trigger').setDescription('What to answer to').setMaxLength(MAX_TRIGGER))
          .addBooleanOption(named('enabled', 'Turn it on or off')),
      ),
    )
    .addSubcommand((s) => which(s.setName('message').setDescription('Edit the answer')))
    .addSubcommand(subcommand('list', 'List the auto responses'))
    .addSubcommand((s) => which(s.setName('delete').setDescription('Delete an auto response'))),

  async execute(interaction) {
    await inServer(interaction, async (ctx, sub) => {
      const o = ctx.options
      const { autoResponses } = await getConfig(ctx.guildId)
      if (sub === 'list') {
        const lines = autoResponses.map((r) => `${r.match === 'regex' ? code(r.trigger) : `**${r.trigger}**`}${r.enabled ? '' : ' (off)'}: ${clip((r.message.content || r.message.embed?.title || r.message.embed?.description || 'an embed').replace(/\s+/g, ' '), 80)}`)
        await ctx.editReply({
          embeds: [infoEmbed('Auto responses').setDescription(clip(lines.join('\n'), 4000) || 'There are none yet. Add one with `/autoresponder add`.')],
          components: [dashboardRow(ctx.guildId, 'autoresponder')],
        })
        return
      }
      const change = given({ trigger: o.getString('trigger'), match: o.getString('match'), reply: o.getBoolean('reply'), deleteTrigger: o.getBoolean('delete_trigger'), cooldown: o.getInteger('cooldown'), enabled: sub === 'edit' ? o.getBoolean('enabled') : null })

      if (sub === 'add') {
        const r = await saveAutoResponse(ctx.guild, null, { ...change, message: textMessage(o.getString('response', true).replaceAll('\\n', '\n')) })
        await ctx.editReply(`${r.match === 'regex' ? `I'll answer messages that match ${code(r.trigger)}` : `I'll answer messages with "${r.trigger}" (${MATCH_LABELS[r.match].toLowerCase()})`}. Add an embed with \`/autoresponder message\`.`)
        return
      }

      const id = pickedId(ctx, 'response')
      const response = autoResponses.find((r) => r.id === id)
      if (!response) throw new CommandError('Pick an auto response from the list.')
      if (sub === 'delete') {
        await deleteAutoResponse(ctx.guild, id)
        await ctx.editReply(`The answer to ${response.match === 'regex' ? code(response.trigger) : `"${response.trigger}"`} is deleted.`)
      } else if (sub === 'message') {
        await openEditor(ctx, { type: 'autoresponder', id, trigger: clip(response.trigger, 50) }, response.message)
      } else {
        if (!Object.keys(change).length) throw new CommandError('Choose something to change.')
        await saveAutoResponse(ctx.guild, id, change)
        await ctx.editReply('The auto response is updated.')
      }
    })
  },

  async autocomplete(ctx) {
    if (!ctx.guildId) return
    await suggest(ctx, (await getConfig(ctx.guildId)).autoResponses.map((r) => ({ name: r.trigger, value: String(r.id) })))
  },
})
