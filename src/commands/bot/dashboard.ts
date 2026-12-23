import { defineCommand, slash } from '@/bot/command'
import { accountForDiscord, AccountUnavailableError } from '@/lib/account/account'
import { serverAccess } from '@/lib/discord/servers'
import { siteUrl } from '@/lib/site/urls'
import { buildConnectRow } from '@/bot/helpers/checks'
import { CommandError } from '@/bot/helpers/errors'
import { linkButton, row } from '@/bot/helpers/replies'

export default defineCommand({
  category: 'Bot',
  help: "Opens the dashboard on the website. In a server you manage, it goes straight to that server's page.",
  example: '/dashboard',
  data: slash('dashboard', 'Open the Tutla Assistant dashboard'),

  async execute(ctx) {
    await ctx.deferReply({ ephemeral: true })
    const account = await accountForDiscord(ctx.user.id).catch((err) => {
      if (err instanceof AccountUnavailableError) throw new CommandError("Couldn't reach the Tutla account service. Try again in a minute.")
      throw err
    })
    if (!account) {
      await ctx.editReply({
        content: 'The dashboard needs a Tutla account. Connect yours, then run `/dashboard` again.',
        components: [buildConnectRow(ctx.user.id)],
      })
      return
    }
    // Null in DMs, and in servers where only the user has me installed.
    const guild = ctx.inCachedGuild() ? ctx.guild : null
    const access = guild && (await serverAccess(guild, account))
    const link = (label: string, path: string) => linkButton(label, `${siteUrl()}${path}`)
    await ctx.editReply({
      content: access
        ? `Here's the dashboard of **${guild.name}**.`
        : guild
          ? "You can't change the settings of this server, but here are your own servers."
          : "Here's your dashboard, with your profile and your servers.",
      components: [
        row(
          ...(access ? [link('Open server dashboard', `/dashboard/${guild.id}`), link('All servers', '/dashboard')] : [link('Open dashboard', '/dashboard')]),
        ),
      ],
    })
  },
})
