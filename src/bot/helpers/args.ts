/** Reading what was written after a text command, like `!!warn @user 1d "being rude"`. */
import type { GuildMember, User } from 'discord.js'
import type { PrefixCommand, PrefixContext } from '@/bot/command'
import { CommandError, UsageError } from './errors'

/** Split on spaces. "Quoted text" stays one word, without its quotes. */
export function tokenize(text: string): string[] {
  const words: string[] = []
  for (const m of text.matchAll(/"([^"]*)"|“([^”]*)”|(\S+)/g)) words.push(m[1] ?? m[2] ?? m[3])
  return words
}

const UNITS: Record<string, number> = { s: 1_000, m: 60_000, h: 3_600_000, d: 86_400_000, w: 604_800_000 }

/** "30m", "1d12h" or "2w" in milliseconds. Null when it isn't a length of time. */
export function parseDuration(input: string): number | null {
  const text = input.trim().toLowerCase()
  if (!/^(\d+\s*[smhdw]\s*)+$/.test(text)) return null
  let ms = 0
  for (const [, n, unit] of text.matchAll(/(\d+)\s*([smhdw])/g)) ms += Number(n) * UNITS[unit]
  return ms > 0 ? ms : null
}

/** A user ID in a mention like <@123> or <@!123>, or a bare ID. */
export function userId(word: string | undefined): string | null {
  return word?.match(/^(?:<@!?)?(\d{15,21})>?$/)?.[1] ?? null
}

/**
 * The member a command is for: the author of the message it replies to, or else the first word (a
 * mention or an ID), which is then taken off `args`. Throws when there is none.
 */
export async function targetMember(ctx: PrefixContext): Promise<{ member: GuildMember; args: string[] }> {
  const { user, args } = await targetUser(ctx)
  const member = await ctx.message.guild.members.fetch(user.id).catch(() => null)
  if (!member) throw new CommandError(`${user.tag} is not in this server.`)
  return { member, args }
}

/** Like targetMember, for users who don't have to be in the server, such as for bans. */
export async function targetUser(ctx: PrefixContext): Promise<{ user: User; args: string[] }> {
  const id = userId(ctx.args[0])
  if (id) {
    const user = await ctx.message.client.users.fetch(id).catch(() => null)
    if (!user) throw new CommandError('There is no Discord user with that ID.')
    return { user, args: ctx.args.slice(1) }
  }
  if (ctx.replied) return { user: ctx.replied.author, args: ctx.args }
  throw new CommandError('Mention a member, give their ID, or reply to one of their messages.')
}

/** A CommandError that shows how the command is written: "Usage: `!!warn <member> [reason]`". */
export const usageError = (ctx: PrefixContext, command: Pick<PrefixCommand, 'usage'>, problem?: string) =>
  new UsageError(`${problem ? `${problem}\n` : ''}Usage: \`${ctx.prefix}${command.usage}\``)
