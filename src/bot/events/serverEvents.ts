/** Connects everything that is set up for a server to Discord. */
import { Events, type Client, type ClientEvents } from 'discord.js'
import { checkNewMember } from '@/systems/autoban/autoban'
import { moderate } from '@/systems/autodelete/autodelete'
import { respond } from '@/systems/autoresponder/autoresponder'
import { emojiKey } from '@/systems/shared/config'
import { isDirectMessage, onDirectMessage } from '@/systems/forms/forms'
import { onMemberJoin, onMemberLeave } from '@/systems/greetings/greetings'
import { earnFromMessage, restoreRewards } from '@/systems/levels/levels'
import { giveAutoRoles, onRoleReaction } from '@/systems/roles/roles'
import { startSchedule } from '@/bot/schedule'
import { forget, onReactionChange, refreshStarboards } from '@/systems/starboards/starboards'

export function registerServerFeatures(client: Client) {
  const on = <K extends keyof ClientEvents>(event: K, run: (...args: ClientEvents[K]) => Promise<unknown> | undefined) =>
    client.on(event, ((...args: ClientEvents[K]) => void run(...args)?.catch((err) => console.error(`${event} failed:`, err))) as never)

  on(Events.GuildMemberAdd, async (member) => {
    if (await checkNewMember(member)) return
    await Promise.all([onMemberJoin(member), giveAutoRoles(member), restoreRewards(member)])
  })
  on(Events.GuildMemberRemove, onMemberLeave)
  on(Events.MessageCreate, async (message) => {
    if (message.author.bot || message.webhookId || message.system) return
    if (isDirectMessage(message)) return onDirectMessage(message)
    if (!message.inGuild() || (await moderate(message))) return
    await Promise.all([respond(message), earnFromMessage(message)])
  })
  // So that a filter can't be avoided by writing something else first.
  on(Events.MessageUpdate, async (before, after) => {
    if (after.inGuild() && !after.author?.bot && !after.webhookId && !after.system && before.content !== after.content) await moderate(after)
  })

  // Messages and reactions from before the bot started only have IDs, which is all that is needed here.
  type Reaction = ClientEvents['messageReactionRemoveEmoji'][0]
  const reacted = ({ message, emoji }: Reaction) => (message.guild ? onReactionChange(message.guild, message.channelId, message.id, emojiKey(emoji)) : undefined)
  on(Events.MessageReactionAdd, (reaction, user) => Promise.all([reacted(reaction), onRoleReaction(reaction.message, emojiKey(reaction.emoji), user, true)]))
  on(Events.MessageReactionRemove, (reaction, user) => Promise.all([reacted(reaction), onRoleReaction(reaction.message, emojiKey(reaction.emoji), user, false)]))
  on(Events.MessageReactionRemoveEmoji, reacted)
  on(Events.MessageReactionRemoveAll, (message) => (message.guild ? onReactionChange(message.guild, message.channelId, message.id) : undefined))
  on(Events.MessageDelete, (message) => (message.guild ? forget(message.guild, [message.id]) : undefined))
  on(Events.MessageBulkDelete, (messages, channel) => forget(channel.guild, [...messages.keys()]))

  client.once(Events.ClientReady, () => startSchedule(client))
  client.once(Events.ClientReady, () => void refreshStarboards(client).catch((err) => console.error('Refreshing starboards failed:', err)))
}
