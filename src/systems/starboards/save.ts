/** Changes from the dashboard and from commands, so nothing given to these functions is trusted. They throw SettingError for what the user can fix. */
import type { Guild } from 'discord.js'
import { prisma } from '@/lib/database/prisma'
import { embedMessage, type MessageSpec } from '@/lib/messages/message-spec'
import { SettingError } from '@/systems/settings/builder'
import { getConfig } from '@/systems/shared/config'
import { object, parseEmoji, postable, saved, whole } from '@/systems/shared/input'
import { parseSpec, parseTemplate } from '@/systems/shared/messages'
import { updateBoard } from './starboards'
import type { StarboardConfig } from './types'
import { changing, deletePanel, stored, type Kind } from '@/systems/shared/save'
import { removePanel } from '@/systems/shared/panels'

export const MAX_STARBOARDS = 10
const KIND: Kind = { one: 'starboard', many: 'starboards', max: MAX_STARBOARDS }
export const DEFAULT_ENTRY = '**#${rank}** ${emoji} **${count}** · ${user.mention} in ${channel.mention}\n${message.content}\n[Go to the message](${message.link})'

export const DEFAULT_STARBOARD: Record<'board' | 'log', MessageSpec> = {
  board: embedMessage({ title: '${emoji} Starboard', description: '${entries}', footer: 'React with ${emoji} to get a message here' }),
  log: embedMessage(
    { authorName: '${user.name}', authorIcon: '${user.avatar}', description: '${message.content}\n\n[Go to the message](${message.link})', image: '${message.image}', timestamp: true },
    '${emoji} **${count}** in ${channel.mention}',
  ),
}

export async function saveStarboard(guild: Guild, id: unknown, raw: unknown): Promise<StarboardConfig> {
  const input = object(raw)
  const { starboards } = await getConfig(guild.id)
  const now = changing(starboards, id, KIND)

  const value = <K extends keyof StarboardConfig>(key: K, fallback: StarboardConfig[K]) => (key in input ? input[key] : (now?.[key] ?? fallback))
  const mode = value('mode', 'board')
  if (mode !== 'board' && mode !== 'log') throw new SettingError('Choose a board or a log.')
  const channelId = value('channelId', '') as string
  // A board's message can't be used as a log's, so changing the mode without giving a message starts from the default.
  const message = 'message' in input ? input.message : now?.mode === mode ? now.message : DEFAULT_STARBOARD[mode]
  const next = {
    channelId: channelId === now?.channelId ? channelId : postable(guild, channelId).id,
    ...('emoji' in input || !now ? parseEmoji(guild, input.emoji ?? '⭐') : { emoji: now.emoji, emojiKey: now.emojiKey }),
    threshold: whole(value('threshold', 3), 1, 1000, 'The number of reactions'),
    mode,
    size: whole(value('size', 3), 1, 10, 'The number of messages'),
    message: parseSpec(message, mode === 'board' ? 'starBoard' : 'starLog'),
    entry: parseTemplate(value('entry', DEFAULT_ENTRY), 'starEntry', 1000, 'The text for each message') || DEFAULT_ENTRY,
    selfStar: value('selfStar', false) === true,
    enabled: value('enabled', true) === true,
  } as const
  // The old message can't move to another channel, and what was collected doesn't fit another emoji.
  const moved = !!now && (now.channelId !== next.channelId || now.mode !== mode)
  const restarted = !!now && (now.emojiKey !== next.emojiKey || now.mode !== mode)
  const data = { ...stored(next), ...(moved ? { messageId: null } : {}) }
  const row = await saved(
    guild,
    prisma.$transaction(async (tx) => {
      if (restarted) await tx.starredMessage.deleteMany({ where: { starboardId: now.id } })
      return now ? tx.starboard.update({ where: { id: now.id }, data }) : tx.starboard.create({ data: { guildId: guild.id, ...data } })
    }),
  )
  // A board that is no longer updated would only be confusing.
  if (moved) await removePanel(guild, now)
  await updateBoard(guild, row.id)
  return (await getConfig(guild.id)).starboards.find((s) => s.id === row.id) ?? { ...next, id: row.id, messageId: row.messageId }
}

export async function deleteStarboard(guild: Guild, id: unknown): Promise<void> {
  await deletePanel(guild, prisma.starboard, (await getConfig(guild.id)).starboards, id, KIND)
}
