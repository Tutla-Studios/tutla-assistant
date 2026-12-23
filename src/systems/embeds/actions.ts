'use server'

/** What the embeds tab of the dashboard can do. The checks are in the functions these call. */
import { userValues } from '@/systems/shared/messages'
import { type ActionResult, change } from '@/website/dashboard/change'
import { deleteEmbed, saveEmbed, sendEmbed } from './embeds'

export async function updateEmbed(guildId: string, name: string, message: unknown): Promise<ActionResult> {
  return change(guildId, 'team', (guild) => saveEmbed(guild, name, message))
}

export async function removeEmbed(guildId: string, id: number): Promise<ActionResult> {
  return change(guildId, 'team', (guild) => deleteEmbed(guild, id))
}

export async function postEmbed(guildId: string, channelId: string, message: unknown): Promise<ActionResult> {
  return change(guildId, 'team', async (guild, viewer) => {
    const member = viewer.discord ? await guild.members.fetch(viewer.discord.id).catch(() => null) : null
    return sendEmbed(guild, channelId, message, {
      sender: member ? { ...userValues(member.user, member) } : { 'user.name': viewer.name, 'user.username': viewer.username, 'user.mention': viewer.name },
      // Only people who could ping everyone themselves can do it from here.
      everyone: !!member?.permissions.has('MentionEveryone'),
    })
  })
}
