/**
 * Punishing many members at once, for raids: by a list of IDs, by a word in their names, or by how new
 * their accounts are or when they joined. Staff see who it is for and confirm first.
 */
import { randomUUID } from 'node:crypto'
import { ButtonStyle, type Guild, type GuildMember } from 'discord.js'
import { CommandError } from '@/bot/helpers/errors'
import { button, row } from '@/bot/helpers/replies'
import { allMembers } from '@/systems/staff/staff'
import { punish } from './cases'
import type { Punishment } from './types'

export type MassType = Extract<Punishment, 'ban' | 'kick' | 'mute' | 'warn'>
export const MASS_TYPES: MassType[] = ['ban', 'kick', 'mute', 'warn']
const MOST = 500

export interface MassFilter {
  /** IDs or mentions. */
  ids?: string[]
  /** Their username or display name contains this. */
  name?: string
  /** Accounts made within this many milliseconds. */
  createdWithin?: number
  /** Joined within this many milliseconds. */
  joinedWithin?: number
}

interface Pending {
  guildId: string
  moderatorId: string
  type: MassType
  userIds: string[]
  reason: string
  duration: number | null
  until: number
}

const globalForMass = globalThis as unknown as { massPending?: Map<string, Pending> }
const pending: Map<string, Pending> = (globalForMass.massPending ??= new Map())

/** Who a filter is for. Bots, the owner and the moderator themselves are left out. */
export async function massTargets(guild: Guild, moderator: GuildMember, f: MassFilter): Promise<string[]> {
  const now = Date.now()
  const ids = new Set((f.ids ?? []).map((x) => x.match(/\d{15,21}/)?.[0]).filter((x): x is string => !!x))
  const byMember = f.name || f.createdWithin || f.joinedWithin
  if (!ids.size && !byMember) throw new CommandError('Give IDs, a name, or how new the accounts are.')
  let found: string[] = [...ids]
  if (byMember) {
    const name = f.name?.toLowerCase()
    const members = (await allMembers(guild)).filter((m) =>
      !m.user.bot &&
      (!name || m.user.username.toLowerCase().includes(name) || m.displayName.toLowerCase().includes(name)) &&
      (!f.createdWithin || now - m.user.createdTimestamp <= f.createdWithin) &&
      (!f.joinedWithin || (m.joinedTimestamp !== null && now - m.joinedTimestamp <= f.joinedWithin)))
    // With IDs and a filter, only the IDs that match it.
    found = ids.size ? found.filter((id) => members.some((m) => m.id === id)) : members.map((m) => m.id)
  }
  return found.filter((id) => id !== guild.ownerId && id !== moderator.id && id !== guild.client.user.id).slice(0, MOST)
}

/** Ask the moderator to confirm. */
export function askMass(guild: Guild, moderator: GuildMember, type: MassType, userIds: string[], reason: string, duration: number | null) {
  if (!userIds.length) throw new CommandError('Nobody matches that.')
  const id = randomUUID().slice(0, 8)
  pending.set(id, { guildId: guild.id, moderatorId: moderator.id, type, userIds, reason, duration, until: Date.now() + 5 * 60_000 })
  for (const [k, p] of pending) if (p.until < Date.now()) pending.delete(k)
  const shown = userIds.slice(0, 30).map((u) => `<@${u}>`).join(' ')
  return {
    content: `**${type[0].toUpperCase()}${type.slice(1)} ${userIds.length} member${userIds.length === 1 ? '' : 's'}?**${reason ? ` Reason: ${reason}` : ''}\n${shown}${userIds.length > 30 ? ` and ${userIds.length - 30} more` : ''}`,
    components: [row(button(`mod:mass:${id}:yes`, `Yes, ${type} them`, ButtonStyle.Danger), button(`mod:mass:${id}:no`, 'Cancel'))],
    allowedMentions: { parse: [] as never[] },
  }
}

/** Do what was confirmed. Each one is its own case. */
export async function runMass(guild: Guild, id: string, actor: GuildMember, yes: boolean): Promise<string> {
  const p = pending.get(id)
  if (!p || p.guildId !== guild.id || p.until < Date.now()) return 'This expired. Run the command again.'
  if (p.moderatorId !== actor.id) return 'Only who asked for it can confirm it.'
  pending.delete(id)
  if (!yes) return 'Cancelled.'
  let done = 0
  const failed: string[] = []
  for (const userId of p.userIds) {
    const user = await guild.client.users.fetch(userId).catch(() => null)
    if (!user) {
      failed.push(userId)
      continue
    }
    await punish(guild, { type: p.type, user, moderator: actor, reason: p.reason ? `${p.reason} (mass ${p.type})` : `Mass ${p.type}`, duration: p.duration, auto: null })
      .then(() => done++)
      .catch(() => failed.push(user.username))
  }
  return `${done} of ${p.userIds.length} done.${failed.length ? ` Not done: ${failed.slice(0, 20).join(', ')}${failed.length > 20 ? '…' : ''}` : ''}`
}
