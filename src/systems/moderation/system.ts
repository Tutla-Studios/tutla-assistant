/** Moderation's events, timers and buttons. */
import { ActionRowBuilder, AuditLogEvent, Events, ModalBuilder, TextInputBuilder, TextInputStyle, type Client, type Guild, type GuildAuditLogsEntry, type Message, type ModalActionRowComponentBuilder } from 'discord.js'
import { parseDuration } from '@/bot/helpers/args'
import { CommandError } from '@/bot/helpers/errors'
import { hidden } from '@/bot/helpers/replies'
import { defineSystem, listener, type Component } from '@/systems/shared/system'
import { staffCheck } from '@/systems/staff/staff'
import { afterDiscordAutomod, automodJoin, automodMessage } from './automod'
import { answerAppeal, answerBan, expireCases, hasCases, manualCase, modSetup, punish, submitAppeal } from './cases'
import { rememberDeleted, rememberMessage } from './history'
import { runMass } from './mass'
import { answerReport, makeReport } from './reports'
import { dropDraft, reviewModal, takeDraft } from './review'
import { spellDuration, type CaseType } from './types'

const PERMISSION_OF: Partial<Record<CaseType, 'warn' | 'mute' | 'kick' | 'ban' | 'note'>> = { warn: 'warn', mute: 'mute', kick: 'kick', softban: 'kick', tempban: 'ban', ban: 'ban', note: 'note' }

/** What was done in Discord itself, not by the bot, becomes a case. */
async function fromAudit(entry: GuildAuditLogsEntry, guild: Guild) {
  if (!entry.executorId || entry.executorId === guild.client.user.id || !entry.targetId) return
  const { settings } = await modSetup(guild.id)
  if (!settings.enabled || !settings.trackManual) return
  const user = await guild.client.users.fetch(entry.targetId).catch(() => null)
  if (!user) return
  const moderator = await guild.members.fetch(entry.executorId).catch(() => null)
  const reason = entry.reason ?? ''
  switch (entry.action) {
    case AuditLogEvent.MemberBanAdd: return manualCase(guild, 'ban', user, moderator, reason)
    case AuditLogEvent.MemberBanRemove: return manualCase(guild, 'unban', user, moderator, reason)
    case AuditLogEvent.MemberKick: return manualCase(guild, 'kick', user, moderator, reason)
    case AuditLogEvent.MemberUpdate: {
      const change = entry.changes.find((c) => c.key === 'communication_disabled_until')
      if (!change) return
      if (change.new) {
        const seconds = Math.max(1, Math.round((Date.parse(String(change.new)) - Date.now()) / 1000))
        return manualCase(guild, 'mute', user, moderator, reason, seconds)
      }
      return manualCase(guild, 'unmute', user, moderator, reason)
    }
  }
}

async function onModComponent(i: Component): Promise<unknown> {
  const [, action, a, b] = i.customId.split(':')

  // From a direct message: the server is in the ID.
  if (action === 'appeal') {
    const guild = i.client.guilds.cache.get(a)
    if (!guild) throw new CommandError("I'm no longer in that server.")
    const { settings } = await modSetup(guild.id)
    if (i.isButton()) {
      const input = new TextInputBuilder().setCustomId('text').setLabel(settings.appeals.question.slice(0, 45)).setStyle(TextInputStyle.Paragraph).setMinLength(10).setMaxLength(2000)
      return i.showModal(new ModalBuilder().setCustomId(`mod:appeal:${a}:${b}`).setTitle('Appeal').addComponents(new ActionRowBuilder<ModalActionRowComponentBuilder>().addComponents(input)))
    }
    if (i.isModalSubmit()) return i.reply(await submitAppeal(guild, Number(b), i.user, i.fields.getTextInputValue('text')))
    return
  }

  if (!i.inCachedGuild()) return

  // The form of the "Report" apps: a = who, b = the message ("0" for none).
  if (action === 'reportform' && i.isModalSubmit()) {
    await i.deferReply({ ephemeral: true })
    const user = await i.client.users.fetch(a)
    const message = b !== '0' && i.channel ? await i.channel.messages.fetch(b).catch(() => null) : null
    return i.editReply(await makeReport(i.guild, i.member, user, i.fields.getTextInputValue('reason'), message))
  }

  // Reviewing a punishment before it is done.
  if (action === 'reviewopen' || action === 'reviewcancel' || action === 'review') {
    const draft = takeDraft(a, i.guildId, i.user.id)
    if (typeof draft === 'string') return i.reply(hidden(draft))
    if (action === 'reviewcancel' && i.isButton()) {
      dropDraft(a)
      return i.update({ content: 'Cancelled.', components: [] })
    }
    if (action === 'reviewopen' && i.isButton()) return i.showModal(reviewModal(a, draft))
    if (!i.isModalSubmit()) return
    const need = PERMISSION_OF[draft.type]
    if (need && !(await staffCheck(i.member, need)) && !i.member.permissions.has('ModerateMembers')) return i.reply(hidden("You can't do that anymore."))
    const lengthText = draft.type === 'mute' || draft.type === 'tempban' ? i.fields.getTextInputValue('length') : ''
    const ms = lengthText ? parseDuration(lengthText) : null
    if (lengthText && !ms) return i.reply(hidden('Write the length like 30m, 1d or 2w.'))
    dropDraft(a)
    await i.deferReply({ ephemeral: true })
    const user = await i.client.users.fetch(draft.userId)
    const channel = draft.proof ? i.guild.channels.cache.get(draft.proof.channelId) : undefined
    const proofMessage = draft.proof && channel?.isTextBased() ? await channel.messages.fetch(draft.proof.messageId).catch(() => null) : null
    const c = await punish(i.guild, { type: draft.type, user, moderator: i.member, reason: i.fields.getTextInputValue('reason'), duration: ms ? Math.round(ms / 1000) : draft.duration, evidence: draft.evidence, proofMessage })
    const numbered = await hasCases(i.guild)
    const text = `**${c.userName}**: ${c.type}${c.duration ? ` for ${spellDuration(c.duration)}` : ''}${numbered ? `, case ${c.number}` : ''}${c.reason ? `: ${c.reason}` : ''}`
    if (i.message) await i.message.edit({ content: text, components: [] }).catch(() => null)
    return i.editReply(text)
  }

  if (!i.isButton()) return
  if (action === 'report') {
    if (!(await staffCheck(i.member, 'reports')) && !i.member.permissions.has('ModerateMembers')) return i.reply(hidden('Only staff who handle reports can do this.'))
    await i.deferReply({ ephemeral: true })
    return i.editReply(await answerReport(i.guild, Number(a), b as 'warn' | 'mute' | 'ban' | 'accept' | 'ignore', i.member))
  }
  if (action === 'mass') {
    await i.update({ components: [] })
    return i.followUp(hidden(await runMass(i.guild, a, i.member, b === 'yes')))
  }
  if (action === 'ban') {
    if (!(await staffCheck(i.member, 'ban'))) return i.reply(hidden('Only staff who may ban can answer this.'))
    const answer = await answerBan(i.guild, Number(a), b === 'yes', i.member)
    await i.update({ components: [] })
    return i.followUp(hidden(answer))
  }
  if (action === 'appealed') {
    if (!(await staffCheck(i.member, 'pardon'))) return i.reply(hidden('Only staff who may pardon cases can answer appeals.'))
    const answer = await answerAppeal(i.guild, Number(a), b === 'yes', i.member)
    await i.update({ components: [] })
    return i.followUp(hidden(answer))
  }
}

const everyServer = (run: (guild: Guild) => Promise<unknown>) => async (client: Client) => {
  for (const guild of client.guilds.cache.values()) await run(guild).catch((err) => console.error(`Moderation timer failed in ${guild.name}:`, err))
}

/** Keep their last messages for cases, then let automod look at it. */
async function onMessage(message: Message<true>): Promise<boolean> {
  const { settings } = await modSetup(message.guildId)
  if (settings.enabled && settings.history.keep && (await hasCases(message.guild))) rememberMessage(message)
  return automodMessage(message)
}

export const moderation = defineSystem({
  guard: { message: onMessage, member: automodJoin },
  listen: (client) => {
    const on = listener(client, 'Moderation ')
    on(Events.MessageDelete, async (message) => {
      if (!message.guildId) return
      const { settings } = await modSetup(message.guildId)
      if (settings.history.keep) rememberDeleted(message, settings.history.deleted)
    })
    on(Events.GuildAuditLogEntryCreate, fromAudit)
    on(Events.AutoModerationActionExecution, afterDiscordAutomod)
  },
  timers: [{ name: 'Ending cases', every: 60_000, run: everyServer(expireCases), atStart: true }],
  components: { mod: onModComponent },
})
