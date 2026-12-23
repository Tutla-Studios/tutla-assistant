import { SlashCommandBuilder, InteractionContextType, type ChatInputCommandInteraction } from 'discord.js'
import { CommandCategory, CommandScope } from '@/bot/command-types'
import { getSettings, resetSetting, saveSetting } from '@/lib/discord/servers'
import { FEED_CHANNEL } from '@/systems/settings'
import { SettingError } from '@/systems/settings/builder'
import { CommandError } from '@/bot/helpers/errors'

export const scope = CommandScope.Global
export const category = CommandCategory.Server
export const help = "Makes the current channel the server's Tutla feed channel. Run it again to unsubscribe."
export const permissions = ['ManageGuild', 'ManageChannels'] as const
export const staffBypass = true

export const data = new SlashCommandBuilder()
  .setName('subscribe')
  .setDescription('Subscribe/unsubscribe this channel to the Tutla feed')
  .setContexts(InteractionContextType.Guild)

export async function execute(ctx: ChatInputCommandInteraction) {
  if (!ctx.inCachedGuild()) throw new CommandError('This command only works in servers I have been added to.')
  const current = (await getSettings(ctx.guildId))[FEED_CHANNEL]
  if (current === ctx.channelId) {
    await resetSetting(ctx.guildId, FEED_CHANNEL)
    await ctx.reply('Unsubscribed channel from Tutla Assistance Feed!')
    return
  }
  try {
    await saveSetting(ctx.guild, FEED_CHANNEL, ctx.channelId)
  } catch (err) {
    throw err instanceof SettingError ? new CommandError(err.message) : err
  }
  await ctx.reply(`Subscribed channel to Tutla Assistance Feed!${current ? ` It was posting in <#${current}> before.` : ''}`)
}
