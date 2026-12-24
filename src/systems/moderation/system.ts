/** Moderation's events, timers and buttons. */
import { ActionRowBuilder, AuditLogEvent, Events, ModalBuilder, TextInputBuilder, TextInputStyle, type Client, type Guild, type GuildAuditLogsEntry, type ModalActionRowComponentBuilder } from 'discord.js'
import { CommandError } from '@/bot/helpers/errors'
import { hidden } from '@/bot/helpers/replies'
import { defineSystem, listener, type Component } from '@/systems/shared/system'
import { staffCheck } from '@/systems/staff/staff'
import { afterDiscordAutomod, automodJoin, automodMessage } from './automod'
import { answerAppeal, answerBan, expireCases, manualCase, modSetup, submitAppeal } from './cases'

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

  if (!i.inCachedGuild() || !i.isButton()) return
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

export const moderation = defineSystem({
  guard: { message: automodMessage, member: automodJoin },
  listen: (client) => {
    const on = listener(client, 'Moderation ')
    on(Events.GuildAuditLogEntryCreate, fromAudit)
    on(Events.AutoModerationActionExecution, afterDiscordAutomod)
  },
  timers: [{ name: 'Ending cases', every: 60_000, run: everyServer(expireCases), atStart: true }],
  components: { mod: onModComponent },
})
