/**
 * Reviewing a punishment before it is done: the moderator sees the reason and length in a form, can
 * change them, and confirms. For `-r` after a text command, or when the server wants it for a kind.
 */
import { randomUUID } from 'node:crypto'
import { ActionRowBuilder, ButtonStyle, ModalBuilder, TextInputBuilder, TextInputStyle, type ModalActionRowComponentBuilder } from 'discord.js'
import { button, row } from '@/bot/helpers/replies'
import { spellDuration, type CaseType, type Evidence } from './types'

export interface Draft {
  guildId: string
  moderatorId: string
  type: CaseType
  userId: string
  userName: string
  reason: string
  duration: number | null
  evidence: Evidence
  /** Where the proof message is, to delete it after. */
  proof?: { channelId: string; messageId: string }
  until: number
}

const globalForReview = globalThis as unknown as { modDrafts?: Map<string, Draft> }
const drafts: Map<string, Draft> = (globalForReview.modDrafts ??= new Map())

export function keepDraft(d: Omit<Draft, 'until'>): string {
  const id = randomUUID().slice(0, 8)
  drafts.set(id, { ...d, until: Date.now() + 10 * 60_000 })
  for (const [k, v] of drafts) if (v.until < Date.now()) drafts.delete(k)
  return id
}

/** The draft, only for the moderator who made it. */
export function takeDraft(id: string, guildId: string, moderatorId: string): Draft | string {
  const d = drafts.get(id)
  if (!d || d.until < Date.now() || d.guildId !== guildId) return 'This expired. Run the command again.'
  if (d.moderatorId !== moderatorId) return 'Only who started it can confirm it.'
  return d
}

export const dropDraft = (id: string) => void drafts.delete(id)

const hasLength = (t: CaseType) => t === 'mute' || t === 'tempban'

export function reviewModal(id: string, d: Draft) {
  const reason = new TextInputBuilder().setCustomId('reason').setLabel('Reason').setStyle(TextInputStyle.Paragraph).setRequired(false).setMaxLength(1000)
  if (d.reason) reason.setValue(d.reason.slice(0, 1000))
  const inputs = [reason]
  if (hasLength(d.type)) {
    const length = new TextInputBuilder().setCustomId('length').setLabel('Length, like 30m, 1d or 2w').setStyle(TextInputStyle.Short).setRequired(d.type === 'tempban').setMaxLength(20)
    if (d.duration) length.setValue(`${Math.round(d.duration / 60)}m`)
    inputs.push(length)
  }
  return new ModalBuilder()
    .setCustomId(`mod:review:${id}`)
    .setTitle(`${d.type[0].toUpperCase()}${d.type.slice(1)} ${d.userName}`.slice(0, 45))
    .addComponents(...inputs.map((i) => new ActionRowBuilder<ModalActionRowComponentBuilder>().addComponents(i)))
}

/** For text commands, which can't open a form: a button that does. */
export const reviewButton = (id: string, d: Draft) => ({
  content: `Check the ${d.type} of **${d.userName}** before it is done${d.duration ? ` (${spellDuration(d.duration)})` : ''}.`,
  components: [row(button(`mod:reviewopen:${id}`, 'Review', ButtonStyle.Primary), button(`mod:reviewcancel:${id}`, 'Cancel'))],
})
