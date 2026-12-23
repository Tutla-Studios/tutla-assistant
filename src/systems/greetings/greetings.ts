/** Welcome and leave messages. */
import type { Guild, GuildMember, PartialGuildMember, User } from 'discord.js'
import { getConfig } from '@/systems/shared/config'
import type { GreetingConfig, GreetingKind } from './types'
import { buildMessage, channelValues, serverValues, userValues } from '@/systems/shared/messages'
import { defineSystem } from '@/systems/shared/system'

export async function sendGreeting(guild: Guild, kind: GreetingKind, config: GreetingConfig, user: User, member: GuildMember | PartialGuildMember | null): Promise<void> {
  const channel = config.channelId ? guild.channels.cache.get(config.channelId) : undefined
  if (!channel?.isTextBased()) return
  const values = { ...serverValues(guild), ...userValues(user, member), ...channelValues(channel) }
  await channel.send(buildMessage(config.message, values, { ping: kind === 'welcome' ? [user.id] : [] }))
}

async function onMemberJoin(member: GuildMember): Promise<void> {
  const config = (await getConfig(member.guild.id)).greetings.welcome
  if (!config?.enabled || (member.user.bot && !config.bots)) return
  const problem = (what: string) => (err: Error) => console.warn(`Can't ${what} in ${member.guild.name}:`, err.message)

  await Promise.all([
    sendGreeting(member.guild, 'welcome', config, member.user, member).catch(problem('welcome a member')),
    // Many people don't accept direct messages.
    config.dm && !member.user.bot && member.send(buildMessage(config.dm, { ...serverValues(member.guild), ...userValues(member.user, member) })).catch(() => null),
  ])
}

async function onMemberLeave(member: GuildMember | PartialGuildMember): Promise<void> {
  const config = (await getConfig(member.guild.id)).greetings.leave
  if (!config?.enabled || (member.user.bot && !config.bots)) return
  await sendGreeting(member.guild, 'leave', config, member.user, member).catch((err) => console.warn(`Can't post a leave message in ${member.guild.name}:`, err.message))
}

export const greetings = defineSystem({
  onMemberJoin,
  onMemberLeave,
})
