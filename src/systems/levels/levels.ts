/** Levels members earn by writing and talking in a server. */
import { AttachmentBuilder, ChannelType, type Client, type Guild, type GuildMember, type GuildTextBasedChannel, type Message } from 'discord.js'
import { createCanvas, GlobalFonts, loadImage, type SKRSContext2D } from '@napi-rs/canvas'
import { SettingError } from '@/systems/settings/builder'
import { fontPath } from '@/bot/helpers/images'
import { type LeaderboardEntry, levelOf, type LevelsConfig, MAX_LEVEL, MAX_XP, xpForLevel } from './types'
import { prisma } from '@/lib/database/prisma'
import { getConfig } from '@/systems/shared/config'
import { giveable, json, knownRoles, maybePostable, object, objects, oneOf, saved, strings, whole } from '@/systems/shared/input'
import { buildMessage, channelValues, parseSpec, serverValues, userValues } from '@/systems/shared/messages'

// ── setting up ───────────────────────────────────────────────────────────────

export async function saveLevels(guild: Guild, raw: unknown): Promise<void> {
  const input = object(raw)
  const now = (await getConfig(guild.id)).levels
  const rewards = objects(input.rewards, 50, 'level roles').map((r) => ({ level: whole(r.level, 1, MAX_LEVEL, 'The level of a role'), roleId: String(r.roleId ?? '') }))
  giveable(guild, rewards.map((r) => r.roleId), now.rewards.map((r) => r.roleId), { max: 50 })
  const boosts = objects(input.boosts, 25, 'boosts').map((b) => ({ roleId: String(b.roleId ?? ''), percent: whole(b.percent, 0, 1000, 'A boost') }))
  if (boosts.some((b) => !guild.roles.cache.has(b.roleId) && !now.boosts.some((x) => x.roleId === b.roleId))) throw new SettingError('Choose a role for every boost.')

  const next: LevelsConfig = {
    enabled: input.enabled === true,
    minXp: whole(input.minXp, 0, 1000, 'The least XP'),
    maxXp: whole(input.maxXp, 0, 1000, 'The most XP'),
    cooldown: whole(input.cooldown, 0, 3600, 'The cooldown'),
    voiceXp: whole(input.voiceXp, 0, 1000, 'The XP for talking'),
    announce: oneOf(input.announce, ['same', 'channel', 'dm', 'off'], 'Choose where new levels are announced.'),
    channelId: maybePostable(guild, input.channelId, now.channelId, 'channel for new levels'),
    message: parseSpec(input.message, 'levelUp'),
    rewards: rewards.sort((a, b) => a.level - b.level),
    stack: input.stack === true,
    ignoredChannels: strings(input.ignoredChannels, 100).filter((id) => guild.channels.cache.has(id)),
    ignoredRoles: knownRoles(guild, input.ignoredRoles),
    boosts,
  }
  if (next.minXp > next.maxXp) throw new SettingError("The least XP can't be more than the most XP.")
  if (next.announce === 'channel' && !next.channelId) throw new SettingError('Choose the channel for new levels.')
  const data = { ...next, message: json(next.message), rewards: json(next.rewards), ignoredChannels: json(next.ignoredChannels), ignoredRoles: json(next.ignoredRoles), boosts: json(next.boosts) }
  await saved(guild, prisma.levelConfig.upsert({ where: { guildId: guild.id }, update: data, create: { guildId: guild.id, ...data } }))
}

// ── earning ──────────────────────────────────────────────────────────────────

/** "<server>:<user>" to when their next message counts. */
const cooldowns = new Map<string, number>()

/** XP with the member's best boost. */
function boosted(config: LevelsConfig, member: GuildMember, xp: number): number {
  const best = Math.max(0, ...config.boosts.filter((b) => member.roles.cache.has(b.roleId)).map((b) => b.percent))
  return Math.round(xp * (1 + best / 100))
}

const ignored = (config: LevelsConfig, member: GuildMember, ...channels: (string | null | undefined)[]) =>
  config.ignoredRoles.some((id) => member.roles.cache.has(id)) || channels.some((id) => !!id && config.ignoredChannels.includes(id))

export async function earnFromMessage(message: Message<true>): Promise<void> {
  const config = (await getConfig(message.guildId)).levels
  if (!config.enabled) return
  const key = `${message.guildId}:${message.author.id}`
  const now = Date.now()
  if ((cooldowns.get(key) ?? 0) > now) return
  const member = message.member ?? (await message.guild.members.fetch(message.author.id).catch(() => null))
  if (!member || ignored(config, member, message.channelId, message.channel.parentId, message.channel.isThread() ? message.channel.parent?.parentId : null)) return
  cooldowns.set(key, now + config.cooldown * 1000)
  if (cooldowns.size > 20_000) for (const [k, until] of cooldowns) if (until <= now) cooldowns.delete(k)
  const xp = config.minXp + Math.floor(Math.random() * (config.maxXp - config.minXp + 1))
  await earn(member, config, boosted(config, member, xp), { messages: 1 }, message.channel)
}

/** A minute of talking for everyone in a voice channel with somebody else. */
export async function earnFromVoice(client: Client): Promise<void> {
  for (const guild of client.guilds.cache.values()) {
    if (guild.voiceStates.cache.size < 2) continue
    const config = (await getConfig(guild.id)).levels
    if (!config.enabled || !config.voiceXp) continue
    for (const channel of guild.channels.cache.values()) {
      if (channel.type !== ChannelType.GuildVoice && channel.type !== ChannelType.GuildStageVoice) continue
      if (channel.id === guild.afkChannelId) continue
      const people = [...channel.members.values()].filter((m) => !m.user.bot)
      if (people.length < 2) continue
      for (const m of people) {
        if (m.voice.deaf || ignored(config, m, channel.id, channel.parentId)) continue
        await earn(m, config, boosted(config, m, config.voiceXp), { voiceMinutes: 1 }, null).catch((err) => console.error('Voice XP failed:', err))
      }
    }
  }
}

async function earn(member: GuildMember, config: LevelsConfig, xp: number, count: { messages?: number; voiceMinutes?: number }, channel: GuildTextBasedChannel | null) {
  const id = { guildId: member.guild.id, userId: member.id }
  const row = await prisma.memberLevel.upsert({
    where: { guildId_userId: id },
    update: { xp: { increment: xp }, messages: { increment: count.messages ?? 0 }, voiceMinutes: { increment: count.voiceMinutes ?? 0 } },
    create: { ...id, xp, ...count },
  })
  const level = levelOf(row.xp).level
  if (level <= levelOf(row.xp - xp).level) return
  const role = await giveRewards(member, config, level)
  await announce(member, config, level, row.xp, role, channel)
}

/** Give the roles for a level, and take the ones that no longer fit. Returns the role of exactly this level. */
export async function giveRewards(member: GuildMember, config: LevelsConfig, level: number): Promise<string | null> {
  if (!config.rewards.length) return null
  const reached = config.rewards.filter((r) => r.level <= level)
  const top = reached.at(-1)?.level
  const wanted = new Set(reached.filter((r) => config.stack || r.level === top).map((r) => r.roleId))
  const usable = (id: string) => !!member.guild.roles.cache.get(id)?.editable
  const add = [...wanted].filter((id) => usable(id) && !member.roles.cache.has(id))
  const remove = config.rewards.map((r) => r.roleId).filter((id) => !wanted.has(id) && usable(id) && member.roles.cache.has(id))
  try {
    if (add.length) await member.roles.add(add, `Level ${level}`)
    if (remove.length) await member.roles.remove(remove, `Level ${level}`)
  } catch (err) {
    console.warn(`Can't change level roles in ${member.guild.name}:`, (err as Error).message)
  }
  return config.rewards.find((r) => r.level === level)?.roleId ?? null
}

async function announce(member: GuildMember, config: LevelsConfig, level: number, xp: number, role: string | null, here: GuildTextBasedChannel | null) {
  if (config.announce === 'off') return
  const set = config.channelId ? member.guild.channels.cache.get(config.channelId) : undefined
  const channel = config.announce === 'same' ? here : config.announce === 'channel' && set?.isTextBased() ? set : null
  if (!channel && config.announce !== 'dm') return
  const values = {
    ...serverValues(member.guild), ...userValues(member.user, member), 'channel.mention': '', 'channel.name': '', 'channel.id': '', ...channelValues(channel),
    level: String(level), xp: xp.toLocaleString('en'), rank: String(await rankOf(member.guild.id, xp)), role: role ? `<@&${role}>` : '',
  }
  const built = buildMessage(config.message, values, { ping: [member.id] })
  await (channel ? channel.send(built) : member.send(built)).catch(() => null)
}

/** Members who come back get their level roles back. */
export async function restoreRewards(member: GuildMember): Promise<void> {
  const config = (await getConfig(member.guild.id)).levels
  if (!config.enabled || !config.rewards.length || member.user.bot) return
  const row = await prisma.memberLevel.findUnique({ where: { guildId_userId: { guildId: member.guild.id, userId: member.id } } })
  if (row) await giveRewards(member, config, levelOf(row.xp).level)
}

// ── looking up and changing ──────────────────────────────────────────────────

const rankOf = async (guildId: string, xp: number) => (await prisma.memberLevel.count({ where: { guildId, xp: { gt: xp } } })) + 1

export async function memberLevel(guildId: string, userId: string) {
  const row = await prisma.memberLevel.findUnique({ where: { guildId_userId: { guildId, userId } } })
  const xp = row?.xp ?? 0
  return { xp, messages: row?.messages ?? 0, voiceMinutes: row?.voiceMinutes ?? 0, rank: await rankOf(guildId, xp), ...levelOf(xp) }
}

export async function leaderboard(guild: Guild, page = 0, size = 10): Promise<{ rows: LeaderboardEntry[]; total: number }> {
  const where = { guildId: guild.id, xp: { gt: 0 } }
  const [rows, total] = await Promise.all([prisma.memberLevel.findMany({ where, orderBy: [{ xp: 'desc' }, { userId: 'asc' }], skip: page * size, take: size }), prisma.memberLevel.count({ where })])
  const ids = rows.map((r) => r.userId)
  const members = ids.length ? await guild.members.fetch({ user: ids, time: 5000 }).catch(() => null) : null
  return {
    total,
    rows: rows.map((r) => {
      const member = members?.get(r.userId)
      return { userId: r.userId, name: member?.displayName ?? 'Former member', avatarUrl: member?.displayAvatarURL({ size: 64 }) ?? null, level: levelOf(r.xp).level, xp: r.xp, messages: r.messages, voiceMinutes: r.voiceMinutes }
    }),
  }
}

/** Set someone's XP, or add to it. */
export async function changeXp(guild: Guild, userId: unknown, how: 'set' | 'add', rawAmount: unknown): Promise<{ xp: number; level: number }> {
  if (typeof userId !== 'string' || !/^\d{15,21}$/.test(userId)) throw new SettingError('Choose a member.')
  const amount = whole(rawAmount, how === 'set' ? 0 : -MAX_XP, MAX_XP, 'The XP')
  const where = { guildId_userId: { guildId: guild.id, userId } }
  const before = (await prisma.memberLevel.findUnique({ where }))?.xp ?? 0
  const xp = Math.min(MAX_XP, Math.max(0, how === 'set' ? amount : before + amount))
  await prisma.memberLevel.upsert({ where, update: { xp }, create: { guildId: guild.id, userId, xp } })
  const { level } = levelOf(xp)
  const member = await guild.members.fetch(userId).catch(() => null)
  if (member) await giveRewards(member, (await getConfig(guild.id)).levels, level)
  return { xp, level }
}

/** Start over. Level roles that were given stay. */
export const resetLevels = (guild: Guild, userId?: string) => prisma.memberLevel.deleteMany({ where: { guildId: guild.id, ...(userId ? { userId } : {}) } })

// ── the card of /level ───────────────────────────────────────────────────────

const FONT = 'TutlaLevel'
let font = false

export async function levelCard(member: { displayName: string; avatarUrl: string }, stats: Awaited<ReturnType<typeof memberLevel>>): Promise<AttachmentBuilder> {
  font ||= !!GlobalFonts.registerFromPath(fontPath('Roboto-Bold'), FONT)
  const [w, h] = [900, 240]
  const canvas = createCanvas(w, h)
  const g = canvas.getContext('2d')
  const box = (x: number, y: number, width: number, height: number, radius: number, fill: string) => {
    g.fillStyle = fill
    g.beginPath()
    g.roundRect(x, y, width, height, radius)
    g.fill()
  }
  box(0, 0, w, h, 28, '#14110b')
  box(12, 12, w - 24, h - 24, 20, '#1c1810')

  const avatar = await loadImage(member.avatarUrl).catch(() => null)
  g.save()
  g.beginPath()
  g.arc(122, 120, 76, 0, Math.PI * 2)
  g.clip()
  if (avatar) g.drawImage(avatar, 46, 44, 152, 152)
  else box(46, 44, 152, 152, 0, '#cdb17f')
  g.restore()
  g.strokeStyle = '#cdb17f'
  g.lineWidth = 5
  g.beginPath()
  g.arc(122, 120, 78, 0, Math.PI * 2)
  g.stroke()

  const text = (t: string, x: number, y: number, size: number, fill: string, align: SKRSContext2D['textAlign'] = 'left') => {
    g.font = `${size}px ${FONT}, sans-serif`
    g.fillStyle = fill
    g.textAlign = align
    g.fillText(t, x, y)
    return g.measureText(t).width
  }
  const level = text(String(stats.level), w - 40, 84, 54, '#cdb17f', 'right')
  text('LEVEL', w - 52 - level, 84, 20, '#8d8168', 'right')
  text(`RANK #${stats.rank.toLocaleString('en')}`, 232, 70, 22, '#8d8168')
  let name = member.displayName
  g.font = `36px ${FONT}, sans-serif`
  while (name.length > 1 && g.measureText(name).width > 400) name = `${name.slice(0, -2)}…`
  text(name, 232, 122, 36, '#f4ecd8')
  const short = (n: number) => (n < 10_000 ? n.toLocaleString('en') : new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(n))
  text(`${short(stats.into)} / ${short(stats.next)} XP`, w - 40, 122, 22, '#b8ac91', 'right')

  box(232, 146, w - 272, 34, 17, '#2d271b')
  const part = Math.min(1, stats.into / stats.next)
  if (part > 0) box(232, 146, Math.max(34, (w - 272) * part), 34, 17, '#cdb17f')
  text(`${short(stats.xp)} XP · ${short(stats.messages)} messages · ${short(stats.voiceMinutes)} voice minutes`, 232, 208, 18, '#8d8168')
  return new AttachmentBuilder(await canvas.encode('png'), { name: 'level.png' })
}

export { xpForLevel }
