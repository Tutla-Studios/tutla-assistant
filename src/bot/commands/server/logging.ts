import { InteractionContextType, SlashCommandBuilder, type AutocompleteInteraction, type ChatInputCommandInteraction } from 'discord.js'
import { CommandCategory, CommandScope, type CommandMeta } from '@/bot/commands/types'
import { eventSetting, findLogEvent, LOG_EVENTS, LOG_GROUPS } from '@/bot/logging/events'
import { dashboardRow, inServer, suggest } from '@/bot/server/command'
import { getConfig } from '@/bot/server/config'
import { saveLogging, setLogEvent } from '@/bot/server/store'
import { POSTABLE } from '@/bot/server/input'
import { field, infoEmbed } from '@/bot/utils/embeds'
import { CommandError } from '@/bot/utils/http'

export const scope = CommandScope.Global
export const category = CommandCategory.Server
export const permissions = ['ManageGuild'] as const
export const subcommands: Record<string, CommandMeta> = {
  view: { help: 'Shows which events are logged in this server, and where.' },
  channel: { help: 'Sets the channel events are logged to: deleted and edited messages, joins, bans, role changes and more.', example: '/logging channel #logs' },
  event: { help: 'Turns logging on or off for one event, or gives it a channel of its own.' },
  ignore: { help: "Stops or starts logging what happens in a channel." },
  avatars: { help: 'Shows the avatar on log entries big or small.' },
  off: { help: 'Stops logging everything that has no channel of its own.' },
}

export const data = new SlashCommandBuilder()
  .setName('logging')
  .setDescription('Log what happens in this server')
  .setContexts(InteractionContextType.Guild)
  .addSubcommand((s) => s.setName('view').setDescription('Show what is logged, and where'))
  .addSubcommand((s) =>
    s
      .setName('channel')
      .setDescription('Set the default log channel')
      .addChannelOption((o) => o.setName('channel').setDescription('Where to log').setRequired(true).addChannelTypes(...POSTABLE)),
  )
  .addSubcommand((s) =>
    s
      .setName('event')
      .setDescription('Change how one event is logged')
      .addStringOption((o) => o.setName('event').setDescription('The event, or all of them').setRequired(true).setAutocomplete(true))
      .addStringOption((o) => o.setName('state').setDescription('On uses the default log channel').addChoices({ name: 'On', value: 'on' }, { name: 'Off', value: 'off' }))
      .addChannelOption((o) => o.setName('channel').setDescription('Log it in this channel instead').addChannelTypes(...POSTABLE)),
  )
  .addSubcommand((s) =>
    s
      .setName('ignore')
      .setDescription("Don't log a channel (run it again to undo)")
      .addChannelOption((o) => o.setName('channel').setDescription('Channel or category').setRequired(true)),
  )
  .addSubcommand((s) =>
    s
      .setName('avatars')
      .setDescription('How big avatars are on log entries')
      .addStringOption((o) => o.setName('size').setDescription('Size').setRequired(true).addChoices({ name: 'Small', value: 'small' }, { name: 'Large', value: 'large' })),
  )
  .addSubcommand((s) => s.setName('off').setDescription('Remove the default log channel'))

export async function autocomplete(ctx: AutocompleteInteraction) {
  await suggest(ctx, [{ name: 'All events', value: 'all' }, ...LOG_EVENTS.map((e) => ({ name: `${e.group}: ${e.label}`, value: e.key }))])
}

export async function execute(interaction: ChatInputCommandInteraction) {
  await inServer(interaction, async (ctx, sub) => {
    switch (sub) {
      case 'view': {
        const { logging } = await getConfig(ctx.guildId)
        const show = (setting: string) => (setting === 'off' ? 'off' : setting === 'on' ? (logging.channelId ? 'on' : 'no channel') : `<#${setting}>`)
        await ctx.editReply({
          embeds: [
            infoEmbed('Logging')
              .setDescription(`Default channel: ${logging.channelId ? `<#${logging.channelId}>` : '**not set**, so only events with a channel of their own are logged'}`)
              .addFields(
                ...LOG_GROUPS.map((g) => field(g, LOG_EVENTS.filter((e) => e.group === g).map((e) => `${e.label}: ${show(eventSetting(e, logging.events))}`).join('\n'))),
                ...(logging.ignoredChannels.length ? [field('Ignored channels', logging.ignoredChannels.map((id) => `<#${id}>`).join(' '), false)] : []),
              ),
          ],
          components: [dashboardRow(ctx.guildId, 'logging')],
        })
        return
      }
      case 'channel': {
        const channel = ctx.options.getChannel('channel', true)
        await saveLogging(ctx.guild, { channelId: channel.id })
        const audit = ctx.guild.members.me?.permissions.has('ViewAuditLog')
        await ctx.editReply(`Logging to ${channel}. Change single events with \`/logging event\`.${audit ? '' : "\nI can't see the audit log here, so I can't say who did something. Give me the View Audit Log permission for that."}`)
        return
      }
      case 'event': {
        const key = ctx.options.getString('event', true)
        const event = findLogEvent(key) ?? LOG_EVENTS.find((e) => e.label.toLowerCase() === key.toLowerCase())
        if (!event && key !== 'all') throw new CommandError('Pick an event from the list.')
        const channel = ctx.options.getChannel('channel')
        const state = ctx.options.getString('state')
        if (!channel && !state) throw new CommandError('Choose on, off or a channel.')
        const setting = state === 'off' ? 'off' : (channel?.id ?? 'on')
        await setLogEvent(ctx.guild, event?.key ?? 'all', setting)
        const { logging } = await getConfig(ctx.guildId)
        const what = event ? `"${event.label}"` : 'Everything'
        await ctx.editReply(
          setting === 'off' ? `${what} is no longer logged.`
          : setting === 'on' && !logging.channelId ? `${what} is on, but there is no default log channel yet. Set one with \`/logging channel\`.`
          : `${what} is logged to <#${setting === 'on' ? logging.channelId : setting}>.`,
        )
        return
      }
      case 'ignore': {
        const channel = ctx.options.getChannel('channel', true)
        const { ignoredChannels } = (await getConfig(ctx.guildId)).logging
        const had = ignoredChannels.includes(channel.id)
        await saveLogging(ctx.guild, { ignoredChannels: had ? ignoredChannels.filter((id) => id !== channel.id) : [...ignoredChannels, channel.id] })
        await ctx.editReply(had ? `${channel} is logged again.` : `What happens in ${channel} is no longer logged.`)
        return
      }
      case 'avatars': {
        const large = ctx.options.getString('size', true) === 'large'
        await saveLogging(ctx.guild, { largeAvatars: large })
        await ctx.editReply(`Avatars on log entries are now ${large ? 'large' : 'small'}.`)
        return
      }
      case 'off':
        await saveLogging(ctx.guild, { channelId: null })
        await ctx.editReply('The default log channel is removed. Events with a channel of their own are still logged.')
    }
  })
}
