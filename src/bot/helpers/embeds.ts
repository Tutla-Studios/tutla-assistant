import { EmbedBuilder, time, TimestampStyles, type APIEmbedField } from 'discord.js'

export const BRAND = 0xcdb17f

export function infoEmbed(title?: string | null): EmbedBuilder {
  const embed = new EmbedBuilder().setColor(BRAND)
  return title ? embed.setTitle(title.slice(0, 256)) : embed
}

/** Discord refuses empty field values, and ones over 1024 characters. */
export function field(name: string, value: unknown, inline = true): APIEmbedField {
  const text = value === null || value === undefined || value === '' ? '-' : String(value)
  return { name, value: text.length > 1024 ? `${text.slice(0, 1023)}…` : text, inline }
}

/** "12 December 2026 (3 hours ago)", in the reader's own timezone. */
export function when(date: Date | string | number | null | undefined): string {
  const d = date ? new Date(date) : null
  if (!d || Number.isNaN(d.getTime())) return '-'
  return `${time(d, TimestampStyles.LongDate)} (${time(d, TimestampStyles.RelativeTime)})`
}

export const num = (n: number | null | undefined) => (n ?? 0).toLocaleString('en')
