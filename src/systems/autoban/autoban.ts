/** Removes accounts that look like spam as they join. */
import { PermissionFlagsBits, type Guild, type GuildMember } from 'discord.js'
import { SettingError } from '@/systems/settings/builder'
import { field, infoEmbed, when } from '@/bot/helpers/embeds'
import { NO_PINGS } from '@/bot/helpers/replies'
import { type AutoBanConfig, signCount } from './types'
import { prisma } from '@/lib/database/prisma'
import { premiumPattern } from '@/systems/autodelete/autodelete'
import { getConfig } from '@/systems/shared/config'
import { json, maybePostable, object, oneOf, phrases, whole, type Editor } from '@/systems/shared/input'
import { findPattern } from '@/systems/shared/pattern'
import { plain } from '@/systems/autodelete/swears'
import { defineSystem } from '@/systems/shared/system'
import { saveSingle } from '@/systems/shared/save'

const PERMISSION = { ban: PermissionFlagsBits.BanMembers, kick: PermissionFlagsBits.KickMembers, timeout: PermissionFlagsBits.ModerateMembers }
const DONE = { ban: 'banned', kick: 'kicked', timeout: 'timed out for a day' }

export async function saveAutoBan(guild: Guild, raw: unknown, editor: Editor): Promise<void> {
  const input = object(raw)
  const now = (await getConfig(guild.id)).autoBan
  const next: AutoBanConfig = {
    enabled: input.enabled === true,
    action: oneOf(input.action, ['ban', 'kick', 'timeout'], 'Choose what happens to these accounts.'),
    minAgeDays: whole(input.minAgeDays ?? 0, 0, 365, 'The account age'),
    noAvatar: input.noAvatar === true,
    randomName: input.randomName === true,
    words: phrases(input.words),
    regex: premiumPattern(input.regex, now.regex, editor),
    needed: whole(input.needed ?? 1, 1, 4, 'The number of signs'),
    channelId: maybePostable(guild, input.channelId, now.channelId, 'channel for reports'),
  }
  const signs = signCount(next)
  if (next.enabled && !signs) throw new SettingError('Choose at least one sign to look for.')
  if (signs && next.needed > signs) throw new SettingError(`You look for ${signs} ${signs === 1 ? 'sign' : 'signs'}, so an account can't have ${next.needed}.`)
  if (next.enabled && !guild.members.me?.permissions.has(PERMISSION[next.action])) throw new SettingError(`Tutla Assistant doesn't have the permission to ${next.action} members here.`)
  const data = { ...next, words: json(next.words) }
  await saveSingle(guild, prisma.autoBan, data)
}

/** Names that look made by a program: "kmzqwxrt", "anna_lopez48213". */
const looksRandom = (name: string) => /\d{4,}$/.test(name) || /[bcdfghjklmnpqrstvwxz]{6,}/.test(name)

/** Which signs of spam an account has. */
export function spamSigns(config: AutoBanConfig, user: { username: string; displayName: string; createdTimestamp: number; avatar: string | null }): string[] {
  const names = [user.username, user.displayName]
  const days = (Date.now() - user.createdTimestamp) / 86_400_000
  const signs: string[] = []
  if (config.minAgeDays && days < config.minAgeDays) signs.push(`account is ${days < 1 ? 'less than a day' : `${Math.floor(days)} days`} old`)
  if (config.noAvatar && !user.avatar) signs.push('no avatar')
  if (config.randomName && looksRandom(user.username)) signs.push('random name')
  // Spam names are often one long word, so this also looks inside words.
  const word = config.words.find((w) => names.some((n) => plain(n).includes(plain(w))))
  if (word) signs.push(`name has "${word}"`)
  else if (config.regex && names.some((n) => findPattern(config.regex!, n))) signs.push('name matches the regex')
  return signs
}

/** True when the member was removed, so they shouldn't be welcomed. */
async function checkNewMember(member: GuildMember): Promise<boolean> {
  const config = (await getConfig(member.guild.id)).autoBan
  if (!config.enabled || member.user.bot) return false
  const signs = spamSigns(config, member.user)
  if (signs.length < Math.max(1, config.needed)) return false

  const reason = `Autoban: ${signs.join(', ')}`
  try {
    if (config.action === 'ban') await member.ban({ reason, deleteMessageSeconds: 3600 })
    else if (config.action === 'kick') await member.kick(reason)
    else await member.timeout(86_400_000, reason)
  } catch (err) {
    console.warn(`Autoban can't ${config.action} a member of ${member.guild.name}:`, (err as Error).message)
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
  return config.action !== 'timeout'
}

export const autoban = defineSystem({
  guard: { member: checkNewMember },
})
