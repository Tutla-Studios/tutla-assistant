'use server'

/** What the music tab of the dashboard can do. Staff with "music blacklist" may change the blacklist. */
import type { Guild } from 'discord.js'
import { SettingError } from '@/systems/settings/builder'
import { staffCheck } from '@/systems/staff/staff'
import { type ActionResult, change } from '@/website/dashboard/change'
import { getPlayer } from './player'
import { addBlock, cleanQueue, removeBlock, saveMusicRules } from './rules'

async function mayBlock(guild: Guild, staff: boolean | undefined, discordId: string | undefined) {
  if (!staff) return
  const member = discordId ? await guild.members.fetch(discordId).catch(() => null) : null
  if (!member || !(await staffCheck(member, 'musicBlacklist'))) throw new SettingError("You don't have the staff permission to change the music blacklist.")
}

export async function updateMusicRules(guildId: string, value: unknown): Promise<ActionResult> {
  return change(guildId, 'team', (guild) => saveMusicRules(guild, value))
}

export async function blockMusic(guildId: string, kind: string, value: string, reason: string): Promise<ActionResult> {
  return change(guildId, 'staff', async (guild, viewer, editor) => {
    await mayBlock(guild, editor.staff, viewer.discord?.id)
    await addBlock(guild, kind, value, reason, viewer.discord?.id ?? null)
    await cleanQueue(guild.id, getPlayer(guild.id))
  })
}

export async function unblockMusic(guildId: string, id: number): Promise<ActionResult> {
  return change(guildId, 'staff', async (guild, viewer, editor) => {
    await mayBlock(guild, editor.staff, viewer.discord?.id)
    await removeBlock(guild, Number(id))
  })
}
