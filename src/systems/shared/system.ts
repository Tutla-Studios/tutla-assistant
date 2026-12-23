/** What a system does by itself, besides its commands and dashboard tab. The list of all systems is in src/bot/systems.ts. */
import type { AnySelectMenuInteraction, ButtonInteraction, Client, ClientEvents, Guild, GuildMember, Message, ModalSubmitInteraction, PartialGuildMember, PartialMessage } from 'discord.js'

export type Component = ButtonInteraction | AnySelectMenuInteraction | ModalSubmitInteraction
type User = ClientEvents['messageReactionAdd'][1]

export interface Timer {
  name: string
  /** In milliseconds. */
  every: number
  run: (client: Client) => Promise<unknown>
  /** Also run it when the bot starts. */
  atStart?: boolean
}

export interface System {
  /** These run before everything else, one after another. Nothing else happens after one that returns true. */
  guard?: {
    member?: (member: GuildMember) => Promise<boolean>
    /** Also for edited messages, so that a filter can't be avoided by writing something else first. */
    message?: (message: Message<true>) => Promise<boolean>
  }
  onReady?: (client: Client) => Promise<unknown>
  onMemberJoin?: (member: GuildMember) => Promise<unknown>
  onMemberLeave?: (member: GuildMember | PartialGuildMember) => Promise<unknown>
  /** Messages from people, in a server. */
  onMessage?: (message: Message<true>) => Promise<unknown>
  onDirectMessage?: (message: Message) => Promise<unknown>
  /** `key` is the emoji, as in emojiKey(). */
  onReaction?: (message: Message | PartialMessage, key: string, user: User, added: boolean) => Promise<unknown> | undefined
  /** All reactions with this emoji are gone, or all of them. */
  onReactionsCleared?: (message: Message | PartialMessage, key?: string) => Promise<unknown> | undefined
  onMessagesDeleted?: (guild: Guild, messageIds: string[]) => Promise<unknown>
  /** For a system that needs events which aren't here. */
  listen?: (client: Client) => void
  timers?: Timer[]
  /** By what the custom ID starts with, before the first ":". */
  components?: Record<string, (i: Component) => Promise<unknown>>
}

export const defineSystem = (system: System): System => system

export const SECOND = 1000
export const HOUR = 3600 * SECOND

/** Listen to events, without a problem in one of them stopping the bot. */
export const listener = (client: Client, prefix = '') =>
  <K extends keyof ClientEvents>(event: K, run: (...args: ClientEvents[K]) => Promise<unknown> | undefined) =>
    client.on(event, ((...args: ClientEvents[K]) => void run(...args)?.catch((err) => console.error(`${prefix}${event} failed:`, err))) as never)
