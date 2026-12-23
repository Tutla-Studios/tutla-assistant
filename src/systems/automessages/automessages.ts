/** Messages that are posted again and again. */
import type { Client, Guild } from 'discord.js'
import { textMessage, type MessageSpec } from '@/lib/messages/message-spec'
import { prisma } from '@/lib/database/prisma'
import { getConfig } from '@/systems/shared/config'
import { saved, line, object, postable, whole } from '@/systems/shared/input'
import { buildMessage, channelValues, parseSpec, serverValues } from '@/systems/shared/messages'
import { changing, deleteItem, stored, type Kind } from '@/systems/shared/save'
import { defineSystem, SECOND } from '@/systems/shared/system'

export const MAX_AUTO_MESSAGES = 20
const KIND: Kind = { one: 'auto message', many: 'auto messages', max: MAX_AUTO_MESSAGES }
export const MIN_MINUTES = 5

export async function saveAutoMessage(guild: Guild, id: unknown, raw: unknown): Promise<void> {
  const input = object(raw)
  const { autoMessages } = await getConfig(guild.id)
  const now = changing(autoMessages, id, KIND)
  const next = {
    name: line(input.name, 1, 60, 'The name'),
    enabled: input.enabled !== false,
    channelId: postable(guild, input.channelId).id,
    message: parseSpec(input.message ?? textMessage(''), 'panel'),
    minutes: whole(input.minutes, MIN_MINUTES, 43_200, 'The number of minutes'),
    replace: input.replace === true,
    skipQuiet: input.skipQuiet === true,
  }
  // Changing the text shouldn't put it off. Anything about when it is posted starts the wait again.
  const restart = !now || now.minutes !== next.minutes || (!now.enabled && next.enabled)
  const data = {
    ...stored(next),
    ...(restart ? { nextAt: new Date(Date.now() + next.minutes * 60_000) } : {}),
    ...(now && now.channelId !== next.channelId ? { lastMessageId: null } : {}),
  }
  await saved(guild, now ? prisma.autoMessage.update({ where: { id: now.id }, data }) : prisma.autoMessage.create({ data: { guildId: guild.id, nextAt: new Date(), ...data } }))
}

export const deleteAutoMessage = (guild: Guild, id: unknown) => deleteItem(guild, prisma.autoMessage, id, KIND)

/** Post what is due. One that was missed while the bot was off is posted once. */
async function runAutoMessages(client: Client): Promise<void> {
  const due = await prisma.autoMessage.findMany({ where: { enabled: true, nextAt: { lte: new Date() } }, take: 100 })
  for (const row of due) {
    await prisma.autoMessage.updateMany({ where: { id: row.id }, data: { nextAt: new Date(Date.now() + row.minutes * 60_000) } })
    const guild = client.guilds.cache.get(row.guildId)
    const channel = guild?.channels.cache.get(row.channelId)
    if (!guild || !channel?.isTextBased()) continue
    if (row.skipQuiet && row.lastMessageId && channel.lastMessageId === row.lastMessageId) continue
    try {
      const sent = await channel.send(buildMessage(row.message as unknown as MessageSpec, { ...serverValues(guild), ...channelValues(channel) }))
      if (row.replace && row.lastMessageId) await channel.messages.delete(row.lastMessageId).catch(() => null)
      await prisma.autoMessage.updateMany({ where: { id: row.id }, data: { lastMessageId: sent.id } })
    } catch (err) {
      console.warn(`Can't post auto message ${row.id} in ${guild.name}:`, (err as Error).message)
    }
  }
}

export const automessages = defineSystem({
  timers: [{ name: 'Auto messages', every: 15 * SECOND, run: runAutoMessages }],
})
