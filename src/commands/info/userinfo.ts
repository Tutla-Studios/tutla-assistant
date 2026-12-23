import { SlashCommandBuilder, GuildMember, PermissionFlagsBits, type ChatInputCommandInteraction, type UserFlagsString } from 'discord.js'
import { CommandCategory, CommandScope, permissionLabel } from '@/bot/command-types'
import { BRAND, field, infoEmbed, when } from '@/bot/helpers/embeds'

export const scope = CommandScope.All
export const category = CommandCategory.Info
export const help = "Shows information about a user's account: age, badges, roles, permissions and more."

export const data = new SlashCommandBuilder()
  .setName('userinfo')
  .setDescription('Get user data')
  .addUserOption((o) => o.setName('user').setDescription('User (default: you)'))

const BADGES: Partial<Record<UserFlagsString, string>> = {
  Staff: 'Discord Staff', Partner: 'Partner', Hypesquad: 'HypeSquad Events', BugHunterLevel1: 'Bug Hunter', BugHunterLevel2: 'Bug Hunter Gold',
  HypeSquadOnlineHouse1: 'Bravery', HypeSquadOnlineHouse2: 'Brilliance', HypeSquadOnlineHouse3: 'Balance',
  PremiumEarlySupporter: 'Early Supporter', VerifiedBot: 'Verified Bot', VerifiedDeveloper: 'Early Verified Bot Developer', ActiveDeveloper: 'Active Developer',
  CertifiedModerator: 'Moderator Alumni',
}

const NOTABLE = [
  'Administrator', 'ManageGuild', 'ManageRoles', 'ManageChannels', 'ManageMessages', 'ManageWebhooks', 'ManageGuildExpressions', 'KickMembers', 'BanMembers', 'ModerateMembers', 'MentionEveryone',
] as const

const STATUS: Record<string, string> = { online: 'Online', idle: 'Idle', dnd: 'Do not disturb', offline: 'Offline', invisible: 'Offline' }

export async function execute(ctx: ChatInputCommandInteraction) {
  const user = await (ctx.options.getUser('user') ?? ctx.user).fetch()
  const member = ctx.options.getUser('user') ? ctx.options.getMember('user') : ctx.member
  const badges = (user.flags?.toArray() ?? []).map((f) => BADGES[f]).filter(Boolean)

  const embed = infoEmbed(user.displayName)
    .setURL(`https://discord.com/users/${user.id}`)
    .setThumbnail(user.displayAvatarURL({ size: 512 }))
    .setColor(user.accentColor ?? BRAND)
    .addFields(
      field('Username', `${user.tag}${user.bot ? ' (bot)' : ''}`),
      field('ID', user.id),
      field('Mention', user.toString()),
      field('Account created', when(user.createdAt), false),
    )
  if (badges.length) embed.addFields(field('Badges', badges.join(', '), false))
  if (user.bannerURL()) embed.setImage(user.bannerURL({ size: 1024 })!)

  if (member instanceof GuildMember) {
    const roles = [...member.roles.cache.values()].filter((r) => r.id !== member.guild.id).sort((a, b) => b.position - a.position)
    const shown = roles.slice(0, 20).join(' ')
    const permissions = member.permissions.has(PermissionFlagsBits.Administrator)
      ? 'Administrator (everything)'
      : NOTABLE.filter((p) => member.permissions.has(p)).map(permissionLabel).join(', ')
    if (member.displayColor) embed.setColor(member.displayColor)
    embed.addFields(
      field('Joined this server', when(member.joinedAt), false),
      ...(member.nickname ? [field('Nickname', member.nickname)] : []),
      ...(member.presence ? [field('Status', STATUS[member.presence.status])] : []),
      ...(member.premiumSince ? [field('Boosting since', when(member.premiumSince))] : []),
      ...(member.isCommunicationDisabled() ? [field('Timed out until', when(member.communicationDisabledUntil))] : []),
      field('Highest role', roles[0]?.toString() ?? 'None'),
      field(`Roles (${roles.length})`, shown ? `${shown}${roles.length > 20 ? ` and ${roles.length - 20} more` : ''}` : 'None', false),
      field('Key permissions', permissions || 'None', false),
    )
  }
  await ctx.reply({ embeds: [embed], allowedMentions: { parse: [] } })
}
