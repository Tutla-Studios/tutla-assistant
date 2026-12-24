/** Removes accounts that look like spam as they join. */
import { PermissionFlagsBits, UserFlags, type Guild, type GuildMember } from 'discord.js'
import { SettingError } from '@/systems/settings/builder'
import { field, infoEmbed, when } from '@/bot/helpers/embeds'
import { NO_PINGS } from '@/bot/helpers/replies'
import { type AutoBanConfig, NAME_PATTERNS, type NamePattern, signCount } from './types'
import { punish } from '@/systems/moderation/cases'
import { prisma } from '@/lib/database/prisma'
import { premiumPattern } from '@/systems/autodelete/autodelete'
import { getConfig } from '@/systems/shared/config'
import { json, knownRoles, line, maybePostable, object, oneOf, phrases, strings, whole, type Editor } from '@/systems/shared/input'
import { findPattern } from '@/systems/shared/pattern'
import { plain } from '@/systems/autodelete/swears'
import { defineSystem } from '@/systems/shared/system'
import { saveSingle } from '@/systems/shared/save'

const PERMISSION = { ban: PermissionFlagsBits.BanMembers, kick: PermissionFlagsBits.KickMembers, timeout: PermissionFlagsBits.ModerateMembers, warn: null, none: null }
const DONE = { ban: 'banned', kick: 'kicked', timeout: 'timed out for a day', warn: 'warned', none: 'found' }

export async function saveAutoBan(guild: Guild, raw: unknown, editor: Editor): Promise<void> {
  const input = object(raw)
  const now = (await getConfig(guild.id)).autoBan
  const next: AutoBanConfig = {
    enabled: input.enabled === true,
    action: oneOf(input.action, ['ban', 'kick', 'timeout', 'warn', 'none'], 'Choose what happens to these accounts.'),
    minAgeDays: whole(input.minAgeDays ?? 0, 0, 3650, 'The account age'),
    maxAgeDays: whole(input.maxAgeDays ?? 0, 0, 3650, 'The oldest account age'),
    createdOn: strings(input.createdOn, 50).map((d) => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || Number.isNaN(Date.parse(d))) throw new SettingError(`"${d}" isn't a date.`)
      return d
    }),
    namePatterns: strings(input.namePatterns, 4).filter((p): p is NamePattern => Object.hasOwn(NAME_PATTERNS, p)),
    tags: strings(input.tags, 50).map((t) => line(t, 1, 4, 'A server tag')),
    unverifiedBots: input.unverifiedBots === true,
    roleId: knownRoles(guild, input.roleId ? [input.roleId] : [])[0] ?? null,
    dm: line(input.dm ?? '', 0, 1000, 'The message to them'),
    makeCase: input.makeCase === true,
    noAvatar: input.noAvatar === true,
    randomName: input.randomName === true,
    words: phrases(input.words),
    regex: premiumPattern(input.regex, now.regex, editor),
    needed: whole(input.needed ?? 1, 1, 4, 'The number of signs'),
    channelId: maybePostable(guild, input.channelId, now.channelId, 'channel for reports'),
  }
  const signs = signCount(next)
  if (next.enabled && !signs && !next.unverifiedBots) throw new SettingError('Choose at least one sign to look for.')
  if (next.minAgeDays && next.maxAgeDays && next.maxAgeDays <= next.minAgeDays) throw new SettingError('The oldest age has to be more than the youngest.')
  if (next.roleId && !guild.roles.cache.get(next.roleId)?.editable) throw new SettingError("Tutla Assistant can't give that role. Put its own role above it.")
  if (next.enabled && !signs && next.unverifiedBots) next.needed = 1
  if (signs && next.needed > signs) throw new SettingError(`You look for ${signs} ${signs === 1 ? 'sign' : 'signs'}, so an account can't have ${next.needed}.`)
  const permission = PERMISSION[next.action]
  if (next.enabled && permission && !guild.members.me?.permissions.has(permission)) throw new SettingError(`Tutla Assistant doesn't have the permission to ${next.action} members here.`)
  const data = { ...next, words: json(next.words), createdOn: json(next.createdOn), namePatterns: json(next.namePatterns), tags: json(next.tags) }
  await saveSingle(guild, prisma.autoBan, data)
}

/** Names that look made by a program: "kmzqwxrt", "anna_lopez48213". */
const looksRandom = (name: string) => /\d{4,}$/.test(name) || /[bcdfghjklmnpqrstvwxz]{6,}/.test(name)

/** Which signs of spam an account has. */
export function spamSigns(config: AutoBanConfig, user: { username: string; displayName: string; createdTimestamp: number; avatar: string | null; primaryGuild?: { tag: string | null } | null }): string[] {
  const names = [user.username, user.displayName]
  const days = (Date.now() - user.createdTimestamp) / 86_400_000
  const signs: string[] = []
  if (config.minAgeDays && days < config.minAgeDays && (!config.maxAgeDays || days < config.maxAgeDays)) signs.push(`account is ${days < 1 ? 'less than a day' : `${Math.floor(days)} days`} old`)
  else if (!config.minAgeDays && config.maxAgeDays && days < config.maxAgeDays) signs.push(`account is younger than ${config.maxAgeDays} days`)
  const made = new Date(user.createdTimestamp).toISOString().slice(0, 10)
  if (config.createdOn.includes(made)) signs.push(`account made on ${made}`)
  if (config.noAvatar && !user.avatar) signs.push('no avatar')
  const pattern = config.namePatterns.find((p) => NAME_PATTERNS[p].regex.test(user.username))
  if (config.randomName && looksRandom(user.username)) signs.push('random name')
  else if (pattern) signs.push('generated name')
  const tag = user.primaryGuild?.tag
  if (tag && config.tags.includes(tag)) signs.push(`server tag ${tag}`)
  // Spam names are often one long word, so this also looks inside words.
  const word = config.words.find((w) => names.some((n) => plain(n).includes(plain(w))))
  if (word) signs.push(`name has "${word}"`)
  else if (config.regex && names.some((n) => findPattern(config.regex!, n))) signs.push('name matches the regex')
  return signs
}

/** True when the member was removed, so they shouldn't be welcomed. */
async function checkNewMember(member: GuildMember): Promise<boolean> {
  const config = (await getConfig(member.guild.id)).autoBan
  if (!config.enabled) return false
  let signs: string[]
  if (member.user.bot) {
    // Bots have no other signs: only whether Discord verified them.
    if (!config.unverifiedBots) return false
    const flags = member.user.flags ?? (await member.user.fetchFlags().catch(() => null))
    if (flags?.has(UserFlags.VerifiedBot)) return false
    signs = ['bot not verified by Discord']
  } else {
    signs = spamSigns(config, member.user)
    if (!signs.length || signs.length < Math.max(1, config.needed)) return false
  }

  const reason = `Join guard: ${signs.join(', ')}`
  // Told first: after a kick or ban they can't be reached.
  if (config.dm) await member.send(config.dm.replaceAll('${server.name}', member.guild.name).slice(0, 2000)).catch(() => null)
  if (config.roleId) await member.roles.add(config.roleId, reason).catch(() => null)
  try {
    if (config.action !== 'none') {
      if (config.makeCase) {
        const type = config.action === 'timeout' ? 'mute' : config.action
        await punish(member.guild, { type, user: member.user, moderator: null, auto: 'joinguard', reason, duration: type === 'mute' ? 86_400 : null })
      } else if (config.action === 'ban') await member.ban({ reason, deleteMessageSeconds: 3600 })
      else if (config.action === 'kick') await member.kick(reason)
      else if (config.action === 'timeout') await member.timeout(86_400_000, reason)
    }
  } catch (err) {
    console.warn(`Join guard can't ${config.action} a member of ${member.guild.name}:`, (err as Error).message)
    return false
  }
  const channel = config.channelId ? member.guild.channels.cache.get(config.channelId) : undefined
  if (channel?.isTextBased()) {
    const embed = infoEmbed(`Spam account ${DONE[config.action]}`)
      .setThumbnail(member.user.displayAvatarURL())
      .addFields(field('User', `${member.user} (${member.user.username})`), field('Account made', when(member.user.createdAt)), field('Why', signs.join('\n'), false))
      .setFooter({ text: `User: ${member.id}` })
    await channel.send({ embeds: [embed], allowedMentions: NO_PINGS }).catch(() => null)
  }
  return config.action === 'ban' || config.action === 'kick'
}

export const autoban = defineSystem({
  guard: { member: checkNewMember },
})
