/** Every system that does something by itself, and what connects them to Discord. */
import { ChannelType, Events, type Client, type ClientEvents } from 'discord.js'
import { autoban } from '@/systems/autoban/autoban'
import { autodelete } from '@/systems/autodelete/autodelete'
import { automessages } from '@/systems/automessages/automessages'
import { autoresponder } from '@/systems/autoresponder/autoresponder'
import { forms } from '@/systems/forms/forms'
import { giveaways } from '@/systems/giveaways/giveaways'
import { greetings } from '@/systems/greetings/greetings'
import { levels } from '@/systems/levels/levels'
import { logging } from '@/systems/logging/handlers'
import { roles } from '@/systems/roles/roles'
import { emojiKey } from '@/systems/shared/config'
import { listener, type System, type Timer } from '@/systems/shared/system'
import { starboards } from '@/systems/starboards/starboards'
import { staff } from '@/systems/staff/system'
import { moderation } from '@/systems/moderation/system'
import { tickets } from '@/systems/tickets/tickets'

/** In the order they run. Autoban, moderation (automod) and autodelete are guards: they decide whether the others get to see a member or message. */
const SYSTEMS: readonly System[] = [autoban, moderation, autodelete, autoresponder, greetings, starboards, roles, levels, forms, tickets, giveaways, automessages, staff, logging]

/** What handles buttons, menus and windows, by what their custom ID starts with. */
export const components: NonNullable<System['components']> = Object.assign({}, ...SYSTEMS.map((s) => s.components))

/** Run something in every system at the same time. */
const all = (run: (system: System) => Promise<unknown> | undefined) => Promise.all(SYSTEMS.map(run))

/** Whether one of the guards stopped it. */
async function stopped(run: (guard: NonNullable<System['guard']>) => Promise<boolean> | undefined): Promise<boolean> {
  for (const { guard } of SYSTEMS) if (guard && (await run(guard))) return true
  return false
}

export function startSystems(client: Client) {
  const on = listener(client)

  on(Events.GuildMemberAdd, async (member) => {
    if (await stopped((g) => g.member?.(member))) return
    await all((s) => s.onMemberJoin?.(member))
  })
  on(Events.GuildMemberRemove, (member) => all((s) => s.onMemberLeave?.(member)))
  on(Events.MessageCreate, async (message) => {
    if (message.author.bot || message.webhookId || message.system) return
    if (message.channel.type === ChannelType.DM) return all((s) => s.onDirectMessage?.(message))
    if (!message.inGuild() || (await stopped((g) => g.message?.(message)))) return
    await all((s) => s.onMessage?.(message))
  })
  on(Events.MessageUpdate, async (before, after) => {
    if (after.inGuild() && !after.author?.bot && !after.webhookId && !after.system && before.content !== after.content) await stopped((g) => g.message?.(after))
  })

  // Messages and reactions from before the bot started only have IDs, which is all that is needed here.
  type Reaction = ClientEvents['messageReactionAdd']
  const reacted = (added: boolean) => (reaction: Reaction[0], user: Reaction[1]) =>
    all((s) => s.onReaction?.(reaction.message, emojiKey(reaction.emoji), user, added))
  on(Events.MessageReactionAdd, reacted(true))
  on(Events.MessageReactionRemove, reacted(false))
  on(Events.MessageReactionRemoveEmoji, ({ message, emoji }) => all((s) => s.onReactionsCleared?.(message, emojiKey(emoji))))
  on(Events.MessageReactionRemoveAll, (message) => all((s) => s.onReactionsCleared?.(message)))
  on(Events.MessageDelete, ({ guild, id }) => (guild ? all((s) => s.onMessagesDeleted?.(guild, [id])) : undefined))
  on(Events.MessageBulkDelete, (messages, { guild }) => all((s) => s.onMessagesDeleted?.(guild, [...messages.keys()])))

  client.once(Events.ClientReady, () => {
    for (const timer of SYSTEMS.flatMap((s) => s.timers ?? [])) start(timer, client)
    void all((s) => s.onReady?.(client)).catch((err) => console.error('Starting a system failed:', err))
  })
  for (const system of SYSTEMS) system.listen?.(client)
}

/** What is due is in the database, so nothing is missed by a restart. Doesn't start again while the last run is still going. */
function start({ name, every, run, atStart }: Timer, client: Client) {
  let busy = false
  const tick = () => {
    if (busy) return
    busy = true
    void run(client)
      .catch((err) => console.error(`${name} failed:`, err))
      .finally(() => (busy = false))
  }
  setInterval(tick, every)
  if (atStart) tick()
}
