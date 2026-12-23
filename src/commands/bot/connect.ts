import { defineCommand, slash } from '@/bot/command'
import { accountForDiscord, AccountUnavailableError } from '@/lib/account/account'
import { siteUrl } from '@/lib/site/urls'
import { buildConnectRow } from '@/bot/helpers/checks'
import { CommandError } from '@/bot/helpers/errors'
import { linkButton, row } from '@/bot/helpers/replies'

export default defineCommand({
  category: 'Bot',
  help: 'Connects your Discord account to your Tutla account, which some commands and the server dashboard need. Run it again to check or refresh the connection.',
  example: '/connect',
  skipChecks: true,
  cooldown: 5,
  data: slash('connect', 'Connect your Tutla account'),

  async execute(ctx) {
    await ctx.deferReply({ ephemeral: true })
    const account = await accountForDiscord(ctx.user.id, { fresh: true }).catch((err) => {
      if (err instanceof AccountUnavailableError) throw new CommandError("Couldn't reach the Tutla account service. Try again in a minute.")
      throw err
    })
    if (!account) {
      await ctx.editReply({
        content: 'Sign in to your Tutla account and connect this Discord account to it. It takes a minute, and you only do it once.',
        components: [buildConnectRow(ctx.user.id)],
      })
      return
    }
    await ctx.editReply({
      content: `You're connected to the Tutla account **${account.name}** (@${account.username}).`,
      components: [
        row(
          linkButton('Open dashboard', `${siteUrl()}/dashboard`),
        ),
      ],
    })
  },
})
