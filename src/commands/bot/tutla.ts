import { ButtonStyle, type ChatInputCommandInteraction } from 'discord.js'
import { defineCommand, slash, subcommand } from '@/bot/command'
import { field, infoEmbed, num, when } from '@/bot/helpers/embeds'
import { CommandError } from '@/bot/helpers/errors'
import { button, linkButton, row } from '@/bot/helpers/replies'
import { accountForDiscord, AccountUnavailableError, type LinkedAccount } from '@/lib/account/account'
import { prisma } from '@/lib/database/prisma'
import { SignInNeededError, tutlaFriends, tutlaProfile, tutlaPurchases, tutlaUser, type ApiProfile } from '@/lib/account/tutla-api'
import { accountUrl, siteUrl } from '@/lib/site/urls'

const PREMIUM = ['None', 'Premium', 'Premium+', 'Elite']
const PROVIDERS: Record<string, string> = { discord: 'Discord', github: 'GitHub', google: 'Google' }

const link = (label: string, url: string) => row(linkButton(label, url))
const lines = (list: string[], none: string, max = 25) => [...list.slice(0, max), ...(list.length > max ? [`and ${list.length - max} more`] : [])].join('\n') || none
const badges = (p: ApiProfile | null) => p?.badges.map((b) => `${b.icon} ${b.label}`).join(', ')
const connections = (p: ApiProfile | null) => (p?.connections ?? []).map((c) => `**${PROVIDERS[c.provider] ?? c.provider}**: ${c.username ?? 'connected'}`)

async function show(ctx: ChatInputCommandInteraction, mine: LinkedAccount) {
  const manage = [link('Manage your account', `${accountUrl()}/dashboard`)]
  switch (ctx.options.getSubcommand()) {
    case 'profile': {
      const [me, profile] = await Promise.all([tutlaUser(mine.id), tutlaProfile(mine.username)])
      const embed = infoEmbed(me.name)
        .setDescription(`@${me.username}${me.bio ? `\n\n${me.bio.slice(0, 1000)}` : ''}`)
        .setThumbnail(/^https:/.test(me.avatarUrl ?? '') ? me.avatarUrl : null)
        .addFields(
          field('Coins', num(me.coins)), field('Premium', PREMIUM[me.premiumTier] ?? me.premiumTier), field('Permission level', me.permissionLevel),
          field('Email', `${me.email}${me.emailVerified ? '' : ' (not verified)'}`), field('Made', when(me.createdAt)), field('Badges', badges(profile)),
        )
      await ctx.editReply({ embeds: [embed], components: manage })
      return
    }
    case 'connections':
      await ctx.editReply({ embeds: [infoEmbed('Connected accounts').setDescription(lines(connections(await tutlaProfile(mine.username)), 'Nothing is connected.'))], components: manage })
      return
    case 'friends': {
      const { friends } = await tutlaFriends(mine.id)
      await ctx.editReply({ embeds: [infoEmbed(`Friends (${num(friends.length)})`).setDescription(lines(friends.map((f) => `**${f.name}** @${f.username}`), "You don't have any friends on Tutla yet."))], components: manage })
      return
    }
    case 'purchases': {
      const { purchases, subscriptions, meta } = await tutlaPurchases(mine.id)
      const day = (iso: string) => `<t:${Math.floor(Date.parse(iso) / 1000)}:d>`
      const price = (p: (typeof purchases)[number]) => (p.coinAmount ? `${num(p.coinAmount)} coins` : p.amount ? `${p.amount.toFixed(2)} ${(p.currency ?? 'usd').toUpperCase()}` : 'free')
      const name = (x: { item: { name: string } | null; app: { name: string } | null }) => `**${x.item?.name ?? 'Item'}**${x.app ? ` (${x.app.name})` : ''}`
      const embed = infoEmbed('Purchases').addFields(
        field('Subscriptions', lines(subscriptions.map((s) => `${name(s)}: ${s.status.toLowerCase()}${s.currentPeriodEnd ? `, until ${day(s.currentPeriodEnd)}` : ''}`), 'None', 10), false),
        field(`Bought (${num(meta.totalPurchases)})`, lines(purchases.map((p) => `${name(p)}: ${price(p)}, ${day(p.createdAt)}`), 'Nothing yet', 10), false),
      )
      await ctx.editReply({ embeds: [embed], components: manage })
      return
    }
    case 'user': {
      const username = ctx.options.getString('username', true).trim().replace(/^@/, '')
      const p = await tutlaProfile(username)
      if (!p) throw new CommandError(`There is no Tutla account called "${username}".`)
      const embed = infoEmbed(p.name)
        .setDescription(`@${p.username}${p.bio ? `\n\n${p.bio.slice(0, 1000)}` : ''}`)
        .setThumbnail(/^https:/.test(p.avatarUrl ?? '') ? p.avatarUrl : null)
        .addFields(field('Premium', PREMIUM[p.premiumTier] ?? p.premiumTier), field('Made', when(p.createdAt)), field('Badges', badges(p)), field('Connected accounts', lines(connections(p), 'None'), false))
      await ctx.editReply({ embeds: [embed] })
      return
    }
    case 'sessions':
      await ctx.editReply(await sessions(mine.id))
  }
}

/** Where a Tutla account is signed in on this website. */
const sessionsOf = (accountId: string) => ({ user: { accounts: { some: { providerId: 'tutla', accountId } } } })

/** "Firefox on Windows", from what the browser says about itself. */
function device(agent: string | null): string {
  const a = agent ?? ''
  const browser = [['Edg/', 'Edge'], ['OPR/', 'Opera'], ['Firefox/', 'Firefox'], ['Chrome/', 'Chrome'], ['Safari/', 'Safari']].find(([key]) => a.includes(key))?.[1]
  const system = [['Windows', 'Windows'], ['Android', 'Android'], ['iPhone', 'iPhone'], ['iPad', 'iPad'], ['Mac OS', 'macOS'], ['Linux', 'Linux']].find(([key]) => a.includes(key))?.[1]
  return [browser ?? 'A browser', system && `on ${system}`].filter(Boolean).join(' ')
}

async function sessions(accountId: string) {
  const rows = await prisma.session.findMany({ where: { ...sessionsOf(accountId), expiresAt: { gt: new Date() } }, orderBy: { updatedAt: 'desc' } })
  const out = button('tutla:signout', 'Sign out everywhere', ButtonStyle.Danger).setDisabled(!rows.length)
  const all = linkButton('All your Tutla sessions', `${accountUrl()}/dashboard`)
  return {
    embeds: [infoEmbed('Signed in to Tutla Assistant').setDescription(lines(rows.map((s) => `**${device(s.userAgent)}**, since ${when(s.createdAt)}`), "You aren't signed in anywhere."))],
    components: [row(out, all)],
  }
}

export default defineCommand({
  category: 'Bot',
  help: 'Shows what is in your Tutla account. Only you can see the answers.',
  account: true,
  subcommands: {
    profile: { help: 'Shows your Tutla account: your coins, premium, badges and more.', example: '/tutla profile' },
    connections: { help: 'Shows the accounts connected to your Tutla account, like Discord and GitHub.' },
    sessions: { help: 'Shows where you are signed in to the Tutla Assistant dashboard, and signs you out everywhere if you like.' },
    friends: { help: 'Shows your friends on Tutla.' },
    purchases: { help: 'Shows what you bought and subscribed to with your Tutla account.' },
    user: { help: 'Looks up the public profile of any Tutla account.' },
  },
  data: slash('tutla', 'Your Tutla account')
    .addSubcommand(subcommand('profile', 'Show your Tutla account'))
    .addSubcommand(subcommand('connections', 'Show the accounts connected to it'))
    .addSubcommand(subcommand('sessions', 'Show where you are signed in to the dashboard'))
    .addSubcommand(subcommand('friends', 'Show your Tutla friends'))
    .addSubcommand(subcommand('purchases', 'Show your purchases and subscriptions'))
    .addSubcommand(
      subcommand('user', 'Look up a Tutla account')
        .addStringOption((o) => o.setName('username').setDescription('Tutla username').setRequired(true).setMaxLength(64)),
    ),

  async execute(ctx) {
    await ctx.deferReply({ ephemeral: true })
    try {
      const mine = await accountForDiscord(ctx.user.id)
      if (!mine) throw new CommandError('Connect your Tutla account first, with `/connect`.')
      await show(ctx, mine)
    } catch (err) {
      if (err instanceof CommandError) throw err
      if (err instanceof SignInNeededError) {
        await ctx.editReply({ content: 'To see this here, sign in to the Tutla Assistant website once. Then run the command again.', components: [link('Sign in', `${siteUrl()}/login`)] })
        return
      }
      if (!(err instanceof AccountUnavailableError)) console.error('/tutla failed:', err)
      throw new CommandError("Couldn't reach your Tutla account. Try again in a minute.")
    }
  },

  async button(i) {
    if (i.customId !== 'tutla:signout') return
    await i.deferUpdate()
    const mine = await accountForDiscord(i.user.id)
    if (!mine) throw new CommandError('Your Tutla account is no longer connected.')
    await prisma.session.deleteMany({ where: sessionsOf(mine.id) })
    await i.editReply(await sessions(mine.id))
  },
})
