/** What happens to staff is kept, and can be posted to a log channel and sent to a webhook. */
import type { Guild } from 'discord.js'
import type { Prisma } from '@/generated/prisma/client'
import { prisma } from '@/lib/database/prisma'
import { infoEmbed } from '@/bot/helpers/embeds'
import { NO_PINGS } from '@/bot/helpers/replies'
import { staffSetup } from './staff'
import { EVENT_LABELS } from './labels'

/** Kinds that are also sent to the webhook. */
const WEBHOOK = new Set(['promote', 'demote', 'award', 'banLimit'])

export interface StaffEventInput {
  userId?: string | null
  actorId?: string | null
  kind: string
  data?: Record<string, unknown>
  /** Shown in the log channel. */
  text?: string
}

export async function staffEvent(guild: Guild, e: StaffEventInput): Promise<void> {
  await prisma.staffEvent.create({ data: { guildId: guild.id, userId: e.userId ?? null, actorId: e.actorId ?? null, kind: e.kind, data: (e.data ?? {}) as Prisma.InputJsonValue } })
  const { settings } = await staffSetup(guild.id)
  const channel = settings.logChannelId ? guild.channels.cache.get(settings.logChannelId) : undefined
  if (channel?.isTextBased()) {
    const embed = infoEmbed(EVENT_LABELS[e.kind] ?? e.kind).setDescription(
      [e.userId && `Who: <@${e.userId}>`, e.actorId && `By: <@${e.actorId}>`, e.text].filter(Boolean).join('\n') || null,
    ).setTimestamp()
    await channel.send({ embeds: [embed], allowedMentions: NO_PINGS }).catch(() => null)
  }
  if (settings.webhookUrl && WEBHOOK.has(e.kind)) {
    await fetch(settings.webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event: e.kind, guildId: guild.id, userId: e.userId ?? null, actorId: e.actorId ?? null, data: e.data ?? {}, at: new Date().toISOString() }),
      signal: AbortSignal.timeout(5000),
    }).catch((err) => console.warn(`The staff webhook of ${guild.name} failed:`, (err as Error).message))
  }
}
