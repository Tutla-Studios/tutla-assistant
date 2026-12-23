import { InteractionContextType, SlashCommandBuilder, type ChatInputCommandInteraction, type SlashCommandSubcommandBuilder } from 'discord.js'
import { CommandCategory, CommandScope, type CommandMeta } from '@/bot/command-types'
import { dashboardRow, inServer } from '@/systems/shared/command'
import { getConfig } from '@/systems/shared/config'
import type { GreetingKind } from './types'
import { openEditor } from '@/systems/shared/editor'
import { sendGreeting } from './greetings'
import { saveAutoRoles } from '@/systems/roles/roles'
import { DEFAULT_GREETING, saveGreeting } from './save'
import { POSTABLE } from '@/systems/shared/input'
import { field, infoEmbed } from '@/bot/helpers/embeds'
import { CommandError } from '@/bot/helpers/errors'
import { textMessage } from '@/lib/messages/message-spec'

export const scope = CommandScope.Global
export const category = CommandCategory.Server
export const permissions = ['ManageGuild'] as const
export const subcommands: Record<string, CommandMeta> = {
  view: { help: 'Shows how people are welcomed and said goodbye to in this server.' },
  channel: { help: 'Turns on welcome or leave messages, and sets their channel.', example: '/greeting channel welcome #welcome' },
  message: { help: 'Opens the editor for the welcome message, the leave message or the direct message to new members.' },
  role: { help: 'Adds or removes a role that everyone who joins gets.' },
  bots: { help: 'Also greets bots, or stops doing that.' },
  test: { help: 'Posts the welcome or leave message as if you just joined or left.' },
  off: { help: 'Turns off welcome messages, leave messages or the direct message.' },
}

const kind = (s: SlashCommandSubcommandBuilder, dm = false) =>
  s.addStringOption((o) =>
    o
      .setName('kind')
      .setDescription('Which message')
      .setRequired(true)
      .addChoices({ name: 'Welcome', value: 'welcome' }, { name: 'Leave', value: 'leave' }, ...(dm ? [{ name: 'Direct message to new members', value: 'dm' }] : [])),
  )

export const data = new SlashCommandBuilder()
  .setName('greeting')
  .setDescription('Welcome and leave messages')
  .setContexts(InteractionContextType.Guild)
  .addSubcommand((s) => s.setName('view').setDescription('Show how greetings are set up'))
  .addSubcommand((s) =>
    kind(s.setName('channel').setDescription('Set the channel, and turn it on')).addChannelOption((o) => o.setName('channel').setDescription('Where to post').setRequired(true).addChannelTypes(...POSTABLE)),
  )
  .addSubcommand((s) => kind(s.setName('message').setDescription('Edit the message'), true))
  .addSubcommand((s) => s.setName('role').setDescription('Give new members a role (run it again to undo)').addRoleOption((o) => o.setName('role').setDescription('Role').setRequired(true)))
  .addSubcommand((s) => kind(s.setName('bots').setDescription('Also greet bots')).addBooleanOption((o) => o.setName('value').setDescription('Greet bots').setRequired(true)))
  .addSubcommand((s) => kind(s.setName('test').setDescription('Post it as if you just joined or left')))
  .addSubcommand((s) => kind(s.setName('off').setDescription('Turn it off'), true))

export async function execute(interaction: ChatInputCommandInteraction) {
  await inServer(interaction, async (ctx, sub) => {
    const { greetings, autoRoles } = await getConfig(ctx.guildId)
    if (sub === 'view') {
      const show = (k: GreetingKind) => (greetings[k]?.channelId ? `${greetings[k].enabled ? 'On' : 'Off'}, in <#${greetings[k].channelId}>` : 'Not set up')
      await ctx.editReply({
        embeds: [
          infoEmbed('Greetings').addFields(
            field('Welcome message', show('welcome')),
            field('Leave message', show('leave')),
            field('Direct message to new members', greetings.welcome?.dm ? 'On' : 'Off'),
            field('Roles for new members', autoRoles.roleIds.map((id) => `<@&${id}>`).join(' ') || 'None', false),
          ),
        ],
        components: [dashboardRow(ctx.guildId, 'greetings')],
      })
      return
    }
    if (sub === 'role') {
      const role = ctx.options.getRole('role', true)
      const now = autoRoles.roleIds
      const had = now.includes(role.id)
      await saveAutoRoles(ctx.guild, { roleIds: had ? now.filter((id) => id !== role.id) : [...now, role.id] })
      await ctx.editReply({ content: had ? `New members no longer get ${role}.` : `New members get ${role}.`, allowedMentions: { parse: [] } })
      return
    }

    const picked = ctx.options.getString('kind', true)
    const k: GreetingKind = picked === 'leave' ? 'leave' : 'welcome'
    const config = greetings[k]
    switch (sub) {
      case 'channel': {
        const channel = ctx.options.getChannel('channel', true)
        await saveGreeting(ctx.guild, k, { channelId: channel.id, enabled: true })
        await ctx.editReply(`The ${k} message goes to ${channel}. Change it with \`/greeting message\`, and try it with \`/greeting test\`.`)
        return
      }
      case 'message': {
        const dm = picked === 'dm'
        await openEditor(ctx, { type: 'greeting', kind: k, part: dm ? 'dm' : 'message' }, dm ? (config?.dm ?? textMessage('Welcome to **${server.name}**, ${user.name}!')) : (config?.message ?? DEFAULT_GREETING[k]))
        return
      }
      case 'bots': {
        const bots = ctx.options.getBoolean('value', true)
        await saveGreeting(ctx.guild, k, { bots })
        await ctx.editReply(bots ? `Bots get the ${k} message too.` : `Bots don't get the ${k} message.`)
        return
      }
      case 'test':
        if (!config?.channelId) throw new CommandError('Set a channel first, with `/greeting channel`.')
        await sendGreeting(ctx.guild, k, config, ctx.user, ctx.member).catch((err: Error) => {
          throw new CommandError(`Discord didn't accept the message: ${err.message.slice(0, 200)}`)
        })
        await ctx.editReply(`Posted in <#${config.channelId}>.${config.enabled ? '' : ' It is turned off, so nobody else gets it yet.'}`)
        return
      case 'off':
        await saveGreeting(ctx.guild, k, picked === 'dm' ? { dm: null } : { enabled: false })
        await ctx.editReply(picked === 'dm' ? 'New members no longer get a direct message.' : `The ${k} message is off.`)
    }
  })
}
