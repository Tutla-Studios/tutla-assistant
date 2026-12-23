/** Saving and deleting what a server has a list of, like forms and starboards. The checks of what is in them stay with each system. */
import type { ActionRowBuilder, Guild, Message, MessageActionRowComponentBuilder } from 'discord.js'
import type { Prisma } from '@/generated/prisma/client'
import type { MessageSpec } from '@/lib/messages/message-spec'
import { SettingError } from '@/systems/settings/builder'
import { saved } from './input'
import { putPanel, removePanel, type Posted } from './panels'

/** What a list is of, for the messages about it. */
export interface Kind {
  one: string
  many: string
  max: number
}

interface Item {
  id: number
}

/** The parts of a Prisma table that are used here. `D` is what can be written to it. */
interface Table<D> {
  create(args: { data: D & { guildId: string } }): Promise<Item>
  update(args: { where: Item; data: Partial<D> }): Promise<Item>
  delete(args: { where: Item }): Promise<unknown>
  deleteMany(args: { where: { id: number; guildId: string } }): Promise<unknown>
}

/** An item that is there. */
export function existing<T extends Item>(items: T[], id: unknown, kind: Kind): T {
  const item = items.find((x) => x.id === id)
  if (!item) throw new SettingError(`That ${kind.one} no longer exists.`)
  return item
}

/** The item that is changed, or undefined when `id` is null and there is room for a new one. */
export function changing<T extends Item>(items: T[], id: unknown, kind: Kind): T | undefined {
  if (id !== null) return existing(items, id, kind)
  if (items.length >= kind.max) throw new SettingError(`A server can have at most ${kind.max} ${kind.many}.`)
}

type Stored<T> = { [K in keyof T]: [Extract<T[K], object>] extends [never] ? T[K] : null extends T[K] ? never : Prisma.InputJsonValue }

/** Lists and messages are JSON columns. One that may be null has to be given separately, because Prisma has its own null for them. */
export const stored = <T extends object>(values: T) => values as unknown as Stored<T>

export const saveItem = <D extends object>(guild: Guild, table: Table<NoInfer<D>>, now: Item | undefined, data: D): Promise<Item> =>
  saved(guild, now ? table.update({ where: { id: now.id }, data }) : table.create({ data: { guildId: guild.id, ...data } }))

export async function deleteItem(guild: Guild, table: Pick<Table<never>, 'deleteMany'>, id: unknown, kind: Kind): Promise<void> {
  if (typeof id !== 'number') throw new SettingError(`Unknown ${kind.one}.`)
  await saved(guild, table.deleteMany({ where: { id, guildId: guild.id } }))
}

/** Save what a server has only one of. */
export const saveSingle = <D extends object>(
  guild: Guild,
  table: { upsert(args: { where: { guildId: string }; update: NoInfer<D>; create: NoInfer<D> & { guildId: string } }): Promise<unknown> },
  data: D,
) => saved(guild, table.upsert({ where: { guildId: guild.id }, update: data, create: { guildId: guild.id, ...data } }))

type PanelData = { channelId: string; messageId?: string | null }

/** Save an item that has a message in Discord, and post or change that message. */
export async function savePanel<D extends PanelData>(
  guild: Guild,
  table: Table<NoInfer<D>>,
  now: (Item & Posted) | undefined,
  data: D,
  message: MessageSpec,
  components: (id: number) => ActionRowBuilder<MessageActionRowComponentBuilder>[],
): Promise<Message> {
  // The buttons have the ID in them, so a new one is saved before it is posted.
  const { id } = now ?? (await table.create({ data: { guildId: guild.id, ...data } }))
  try {
    const posted = await putPanel(guild, now, data.channelId, message, components(id))
    await saved(guild, table.update({ where: { id }, data: { ...data, messageId: posted.id } }))
    return posted
  } catch (err) {
    if (!now) await table.delete({ where: { id } })
    throw err
  }
}

/** Delete an item and its message in Discord. */
export async function deletePanel<T extends Item & Posted>(guild: Guild, table: Pick<Table<never>, 'deleteMany'>, items: T[], id: unknown, kind: Kind): Promise<void> {
  const now = existing(items, id, kind)
  await saved(guild, table.deleteMany({ where: { id: now.id, guildId: guild.id } }))
  await removePanel(guild, now)
}
