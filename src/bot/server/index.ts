/** Connects greetings, the autoresponder and starboards to Discord. */
import { Events, type Client, type ClientEvents } from 'discord.js'
import { respond } from './autoresponder'
import { emojiKey } from './config'
import { onMemberJoin, onMemberLeave } from './greetings'
import { forget, onReactionChange, refreshStarboards } from './starboards'

export function registerServerFeatures(client: Client) {
  const on = <K extends keyof ClientEvents>(event: K, run: (...args: ClientEvents[K]) => Promise<unknown> | undefined) =>
    client.on(event, ((...args: ClientEvents[K]) => void run(...args)?.catch((err) => console.error(`${event} failed:`, err))) as never)

  on(Events.GuildMemberAdd, onMemberJoin)
  on(Events.GuildMemberRemove, onMemberLeave)
  on(Events.MessageCreate, (message) => (message.inGuild() && !message.author.bot && !message.webhookId && !message.system ? respond(message) : undefined))

  // Messages and reactions from before the bot started only have IDs, which is all that is needed here.
  type Reaction = ClientEvents['messageReactionRemoveEmoji'][0]
  const reacted = ({ message, emoji }: Reaction) => (message.guild ? onReactionChange(message.guild, message.channelId, message.id, emojiKey(emoji)) : undefined)
  on(Events.MessageReactionAdd, (reaction) => reacted(reaction))
  on(Events.MessageReactionRemove, (reaction) => reacted(reaction))
  on(Events.MessageReactionRemoveEmoji, reacted)
  on(Events.MessageReactionRemoveAll, (message) => (message.guild ? onReactionChange(message.guild, message.channelId, message.id) : undefined))
  on(Events.MessageDelete, (message) => (message.guild ? forget(message.guild, [message.id]) : undefined))
  on(Events.MessageBulkDelete, (messages, channel) => forget(channel.guild, [...messages.keys()]))

  client.once(Events.ClientReady, () => void refreshStarboards(client).catch((err) => console.error('Refreshing starboards failed:', err)))
}
