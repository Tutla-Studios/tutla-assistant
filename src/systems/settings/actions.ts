'use server'

/** The settings and the team of a server. */
import { addTeamMember, removeTeamMember, resetSetting, saveSetting } from '@/lib/discord/servers'
import { type ActionResult, change } from '@/website/dashboard/change'
import { activateServerPremium, deactivateServerPremium } from '@/lib/account/server-premium'

/** `value` null clears the setting. */
export async function updateSetting(guildId: string, key: string, value: string | boolean | null): Promise<ActionResult> {
  return change(guildId, 'team', (guild) =>
    value === null ? resetSetting(guild.id, String(key)) : saveSetting(guild, String(key), value),
  )
}

export async function addMember(guildId: string, username: string): Promise<ActionResult> {
  return change(guildId, 'admin', (guild) => addTeamMember(guild.id, String(username)))
}

export async function removeMember(guildId: string, accountId: string): Promise<ActionResult> {
  return change(guildId, 'admin', (guild) => removeTeamMember(guild.id, String(accountId)))
}

/** Turn on the premium modules for the server, with the viewer's premium. */
export async function activatePremium(guildId: string): Promise<ActionResult> {
  return change(guildId, 'admin', (guild, viewer) => activateServerPremium(guild.id, viewer))
}

export async function deactivatePremium(guildId: string): Promise<ActionResult> {
  return change(guildId, 'admin', (guild) => deactivateServerPremium(guild.id))
}
