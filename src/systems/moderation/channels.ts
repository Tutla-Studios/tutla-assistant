/** Locking channels so members can't talk in them, and slowmode. */
import { ChannelType, type Guild, type GuildBasedChannel, type GuildMember, type PermissionOverwriteOptions } from 'discord.js'
import type { Prisma } from '@/generated/prisma/client'
import { prisma } from '@/lib/database/prisma'
import { CommandError } from '@/bot/helpers/errors'
import { NO_PINGS } from '@/bot/helpers/replies'
import { modSetup } from './cases'
import type { LockSettings } from './types'

type Lockable = Extract<GuildBasedChannel, { permissionOverwrites: unknown }>

const lockable = (c: GuildBasedChannel | null | undefined): c is Lockable =>
  !!c && 'permissionOverwrites' in c && [ChannelType.GuildText, ChannelType.GuildAnnouncement, ChannelType.GuildForum, ChannelType.GuildVoice, ChannelType.GuildStageVoice].includes(c.type)

/** The permissions a lock takes away, or gives back to how they were set by the channel's category. */
function change(lock: LockSettings, channel: Lockable, on: boolean): PermissionOverwriteOptions {
  const v = on ? false : null
  const voice = channel.type === ChannelType.GuildVoice || channel.type === ChannelType.GuildStageVoice
  return {
    SendMessages: v,
    ...(lock.threads ? { SendMessagesInThreads: v, CreatePublicThreads: v, CreatePrivateThreads: v } : {}),
    ...(lock.reactions ? { AddReactions: v } : {}),
    ...(voice ? { Connect: v, Speak: v } : {}),
  }
}

async function setLock(guild: Guild, channel: Lockable, on: boolean, actor: GuildMember | null, reason: string, lock: LockSettings) {
  const audit = `${actor ? `${actor.user.username}: ` : ''}${reason || (on ? 'Locked' : 'Unlocked')}`.slice(0, 500)
  const roles = lock.roleIds.length ? lock.roleIds : [guild.id]
  for (const role of roles) await channel.permissionOverwrites.edit(role, change(lock, channel, on), { reason: audit })
  const say = on ? lock.lockMessage : lock.unlockMessage
  if (say && channel.isTextBased()) await channel.send({ content: say.replaceAll('${reason}', reason ? `Reason: ${reason}` : '').replaceAll('${moderator}', actor?.displayName ?? 'staff').trim(), allowedMentions: NO_PINGS }).catch(() => null)
}

export async function lockChannel(guild: Guild, channel: GuildBasedChannel | null, on: boolean, actor: GuildMember | null, reason: string): Promise<string> {
  if (!lockable(channel)) throw new CommandError("That channel can't be locked.")
  const { settings } = await modSetup(guild.id)
  try {
    await setLock(guild, channel, on, actor, reason, settings.lock)
  } catch (err) {
    throw new CommandError(`Discord didn't let me: ${(err as Error).message.slice(0, 200)}`)
  }
  return `${channel} was ${on ? 'locked' : 'unlocked'}.`
}

/** Lock every channel in the lock settings, or every text channel. */
export async function lockAll(guild: Guild, on: boolean, actor: GuildMember | null, reason: string): Promise<string> {
  const { settings } = await modSetup(guild.id)
  const config = await prisma.modConfig.findUnique({ where: { guildId: guild.id }, select: { locked: true } })
  const before = Array.isArray(config?.locked) ? (config.locked as string[]) : []
  const ids = on
    ? settings.lock.channelIds.length
      ? settings.lock.channelIds
      : guild.channels.cache.filter((c) => (c.type === ChannelType.GuildText || c.type === ChannelType.GuildAnnouncement) && c.permissionsFor(guild.id)?.has('SendMessages')).map((c) => c.id)
    : before
  if (!ids.length) throw new CommandError(on ? 'There is nothing to lock.' : 'Nothing was locked with lockall.')
  const done: string[] = []
  for (const id of ids) {
    const channel = guild.channels.cache.get(id)
    if (!lockable(channel)) continue
    await setLock(guild, channel, on, actor, reason, settings.lock).then(() => done.push(id)).catch(() => null)
  }
  const locked = on ? [...new Set([...before, ...done])] : before.filter((id) => !done.includes(id))
  await prisma.modConfig.upsert({ where: { guildId: guild.id }, update: { locked: locked as Prisma.InputJsonValue }, create: { guildId: guild.id, locked: locked as Prisma.InputJsonValue } })
  return `${done.length} channel${done.length === 1 ? ' was' : 's were'} ${on ? 'locked' : 'unlocked'}${done.length < ids.length ? `, ${ids.length - done.length} couldn't be` : ''}.`
}

export async function slowmode(channel: GuildBasedChannel | null, seconds: number, actor: GuildMember | null): Promise<string> {
  if (!channel || !('setRateLimitPerUser' in channel)) throw new CommandError("That channel can't have slowmode.")
  if (seconds < 0 || seconds > 21_600) throw new CommandError('Slowmode can be at most 6 hours.')
  await channel.setRateLimitPerUser(seconds, actor ? `By ${actor.user.username}` : undefined)
  return seconds ? `Slowmode in ${channel} is now ${seconds} second${seconds === 1 ? '' : 's'}.` : `Slowmode in ${channel} is off.`
}
