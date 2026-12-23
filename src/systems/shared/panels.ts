/** The messages with buttons, menus or reactions that members use: for roles, forms and tickets. */
import type { ActionRowBuilder, Guild, GuildTextBasedChannel, Message, MessageActionRowComponentBuilder } from 'discord.js'
import { SettingError } from '@/systems/settings/builder'
import type { MessageSpec } from '@/lib/messages/message-spec'
import { postable } from './input'
import { buildMessage, channelValues, serverValues } from './messages'

const UNKNOWN_MESSAGE = 10008

interface Posted {
  channelId: string | null
  messageId: string | null
}

/** Post a panel, or change the one that is there. Returns its message. */
export async function putPanel(guild: Guild, before: Posted | undefined, channelId: string, message: MessageSpec, components: ActionRowBuilder<MessageActionRowComponentBuilder>[]): Promise<Message> {
  const channel = postable(guild, channelId)
  const built = { ...buildMessage(message, { ...serverValues(guild), ...channelValues(channel) }), components }
  try {
    if (before?.messageId && before.channelId === channelId) {
      const edited = await channel.messages.edit(before.messageId, { ...built, content: built.content ?? null }).catch((err: { code?: number }) => {
        if (err.code === UNKNOWN_MESSAGE) return null
        throw err
      })
      if (edited) return edited
    }
    const sent = await (channel as GuildTextBasedChannel).send(built)
    if (before) await removePanel(guild, before)
    return sent
  } catch (err) {
    if (err instanceof SettingError) throw err
    throw new SettingError(`Discord didn't accept the message: ${(err as Error).message.slice(0, 200)}`)
  }
}

export async function removePanel(guild: Guild, { channelId, messageId }: Posted): Promise<void> {
  const channel = channelId ? guild.channels.cache.get(channelId) : undefined
  if (messageId && channel?.isTextBased()) await channel.messages.delete(messageId).catch(() => null)
}
