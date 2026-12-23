import { defineCommand, serverSlash } from '@/bot/command'
import { getSettings, resetSetting, saveSetting } from '@/lib/discord/servers'
import { FEED_CHANNEL } from '@/systems/settings'
import { assertInServer } from '@/systems/shared/command'

export default defineCommand({
  category: 'Server',
  scope: 'Global',
  help: "Makes the current channel the server's Tutla feed channel. Run it again to unsubscribe.",
  permissions: ['ManageGuild', 'ManageChannels'],
  staffBypass: true,
  data: serverSlash('subscribe', 'Subscribe/unsubscribe this channel to the Tutla feed'),

  async execute(ctx) {
    assertInServer(ctx)
    const current = (await getSettings(ctx.guildId))[FEED_CHANNEL]
    if (current === ctx.channelId) {
      await resetSetting(ctx.guildId, FEED_CHANNEL)
      await ctx.reply('Unsubscribed channel from Tutla Assistance Feed!')
      return
    }
    await saveSetting(ctx.guild, FEED_CHANNEL, ctx.channelId)
    await ctx.reply(`Subscribed channel to Tutla Assistance Feed!${current ? ` It was posting in <#${current}> before.` : ''}`)
  },
})
