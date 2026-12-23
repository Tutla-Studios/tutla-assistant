import { ChannelType, SlashCommandBuilder, InteractionContextType, type Guild, type ChatInputCommandInteraction } from 'discord.js'
import { CommandCategory, CommandScope } from '@/bot/command-types'
import { field, infoEmbed, num, when } from '@/bot/helpers/embeds'
import { CommandError } from '@/bot/helpers/errors'

export const scope = CommandScope.Global
export const category = CommandCategory.Info
export const help = 'Shows information about this server, or another one by invite or ID.'

export const data = new SlashCommandBuilder()
  .setName('server')
  .setDescription('Get server data')
  .setContexts(InteractionContextType.Guild)
  .addStringOption((o) => o.setName('invite').setDescription('Invite code/link of another server'))
  .addStringOption((o) => o.setName('id').setDescription('ID of a server the bot is in'))

const VERIFICATION = ['None', 'Low', 'Medium', 'High', 'Highest']

function guildEmbed(g: Guild) {
  const channels = g.channels.cache.filter((c) => !c.isThread())
  const count = (...types: ChannelType[]) => channels.filter((c) => types.includes(c.type)).size
  const online = g.presences.cache.filter((p) => p.status !== 'offline').size
  const embed = infoEmbed(g.name)
    .addFields(
      field('Owner', `<@${g.ownerId}>`),
      field('Members', `${num(g.memberCount)}${online ? ` (${num(online)} online)` : ''}`),
      field('ID', g.id),
      field('Created', when(g.createdAt), false),
      field('Channels', `${count(ChannelType.GuildText, ChannelType.GuildAnnouncement)} text, ${count(ChannelType.GuildVoice, ChannelType.GuildStageVoice)} voice, ${count(ChannelType.GuildForum, ChannelType.GuildMedia)} forum, ${count(ChannelType.GuildCategory)} categories`, false),
      field('Roles', num(Math.max(g.roles.cache.size - 1, 0))),
      field('Emojis', num(g.emojis.cache.size)),
      field('Stickers', num(g.stickers.cache.size)),
      field('Boosts', `${g.premiumSubscriptionCount ?? 0} (level ${g.premiumTier})`),
      field('Verification', VERIFICATION[g.verificationLevel]),
      ...(g.vanityURLCode ? [field('Vanity link', `discord.gg/${g.vanityURLCode}`)] : []),
    )
    .setFooter({ text: 'Use /userinfo for details about the owner' })
  if (g.description) embed.setDescription(g.description)
  if (g.iconURL()) embed.setThumbnail(g.iconURL({ size: 512 }))
  if (g.bannerURL()) embed.setImage(g.bannerURL({ size: 1024 }))
  return embed
}

export async function execute(ctx: ChatInputCommandInteraction) {
  const invite = ctx.options.getString('invite')
  const id = ctx.options.getString('id')
  await ctx.deferReply()

  if (invite) {
    const inv = await ctx.client.fetchInvite(invite).catch(() => null)
    if (!inv?.guild) throw new CommandError("That invite doesn't work, or doesn't point to a server.")
    const g = inv.guild
    const embed = infoEmbed(g.name).addFields(
      field('Members', `${num(inv.memberCount)} (${num(inv.presenceCount)} online)`),
      field('ID', g.id),
      field('Created', when(g.createdAt), false),
      field('Invite', inv.url),
      field('Invited by', inv.inviter?.tag),
      field('Expires', inv.expiresAt ? when(inv.expiresAt) : 'Never'),
    )
    if ('description' in g && g.description) embed.setDescription(g.description)
    if (g.iconURL()) embed.setThumbnail(g.iconURL({ size: 512 }))
    await ctx.editReply({ embeds: [embed] })
    return
  }

  const g = id ? ctx.client.guilds.cache.get(id) : ctx.guild
  if (!g) throw new CommandError(id ? "I'm not in a server with that ID." : 'This only works in servers I have been added to.')
  await ctx.editReply({ embeds: [guildEmbed(g)], allowedMentions: { parse: [] } })
}
