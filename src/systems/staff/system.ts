/** Staff management's events, timers and buttons. */
import { Events, type Client, type Guild, type GuildMember, type PartialGuildMember } from 'discord.js'
import { CommandError } from '@/bot/helpers/errors'
import { hidden } from '@/bot/helpers/replies'
import { defineSystem, listener, type Component } from '@/systems/shared/system'
import { answerLoa, finishOnboarding, hourly, often, quizStep, review, voiceMinute, welcomeStaff } from './automation'
import { decideSuggestion, evaluateLadder } from './ladder'
import { staffCheck, staffSetup } from './staff'
import { measuring, trackMessage } from './stats'
import { staffEvent } from './events'

const MINUTE = 60_000

/** Run for every server the bot is in, one after another. */
const everyServer = (run: (guild: Guild) => Promise<unknown>) => async (client: Client) => {
  for (const guild of client.guilds.cache.values()) await run(guild).catch((err) => console.error(`Staff timer failed in ${guild.name}:`, err))
}

async function rolesChanged(before: GuildMember | PartialGuildMember, after: GuildMember) {
  if (after.user.bot || before.partial) return
  const added = after.roles.cache.filter((r) => !before.roles.cache.has(r.id))
  const removed = before.roles.cache.filter((r) => !after.roles.cache.has(r.id))
  if (!added.size && !removed.size) return
  const setup = await staffSetup(after.guild.id)
  if (!setup.settings.enabled) return
  const staff = (m: GuildMember | PartialGuildMember) => setup.roles.some((r) => m.roles.cache.has(r.roleId))
  if (!staff(before) && staff(after)) await welcomeStaff(after.guild, after, setup.roles.find((r) => after.roles.cache.has(r.roleId))!.roleId)
  else if (staff(before) && !staff(after)) await staffEvent(after.guild, { userId: after.id, kind: 'left' })
}

async function onStaffComponent(i: Component): Promise<unknown> {
  const [, action, a, b, c] = i.customId.split(':')

  // In direct messages: onboarding, the quiz, and rating a ticket. The server is in the ID.
  if (action === 'onboard' || action === 'quiz' || action === 'answer' || action === 'rate') {
    const guild = i.client.guilds.cache.get(a)
    if (!guild) throw new CommandError("I'm no longer in that server.")
    if (action === 'onboard' && i.isButton()) {
      await i.update({ components: [] })
      return i.followUp(await finishOnboarding(guild, i.user.id))
    }
    if (action === 'quiz' && i.isButton()) {
      const step = await quizStep(guild, Number(b), Number(c))
      return step ? i.update(step) : i.update({ content: 'The quiz has changed. Ask an admin to send it again.', embeds: [], components: [] })
    }
    if (action === 'answer' && i.isStringSelectMenu()) {
      const { settings } = await staffSetup(guild.id)
      const step = Number(b)
      const right = Number(c) + Number(settings.onboarding.quiz[step]?.answer === Number(i.values[0]))
      const next = await quizStep(guild, step + 1, right)
      if (next) return i.update(next)
      const total = settings.onboarding.quiz.length
      // Everything has to be right. They can try again as often as they like.
      if (right < total) return i.update({ content: `You got ${right} of ${total} right. Read the rules again, and try once more.`, embeds: [], components: [(await quizStep(guild, 0, 0))!.components[0]] })
      await i.update({ content: `All ${total} right!`, embeds: [], components: [] })
      return i.followUp(await finishOnboarding(guild, i.user.id))
    }
    if (action === 'rate' && i.isButton()) {
      const staffId = b
      const stars = Number(c)
      const member = await guild.members.fetch(i.user.id).catch(() => null)
      if (!member) throw new CommandError("You're no longer in that server.")
      await review(guild, staffId, member, 'member', stars, '')
      return i.update({ content: `Thank you! You gave ${'★'.repeat(stars)}.`, components: [] })
    }
    return
  }

  if (!i.inCachedGuild()) return
  if (!(await staffCheck(i.member, 'approvePromotions'))) return i.reply(hidden('Only staff who may approve promotions can answer this.'))
  if (action === 'approve' || action === 'deny') {
    await i.deferReply({ ephemeral: true })
    const answer = await decideSuggestion(i.guild, Number(a), action === 'approve', b && b !== 'none' ? b : null, i.member)
    return i.editReply(answer)
  }
  if (action === 'loa' && i.isButton()) {
    const answer = await answerLoa(i.guild, b, a === 'yes', i.member)
    await i.update({ components: [] })
    return i.followUp(hidden(answer))
  }
}

export const staff = defineSystem({
  onMessage: async (message) => {
    if (!message.member) return
    if (!(await measuring(message.guild))) return
    await trackMessage(message.member, message.channelId)
  },
  listen: (client) => {
    const on = listener(client, 'Staff ')
    on(Events.GuildMemberUpdate, rolesChanged)
  },
  timers: [
    { name: 'Staff ladder and automation', every: 60 * MINUTE, run: everyServer(async (guild) => { await hourly(guild); await evaluateLadder(guild) }) },
    { name: 'Staff shifts', every: 5 * MINUTE, run: everyServer(often) },
    { name: 'Staff voice minutes', every: MINUTE, run: everyServer(voiceMinute) },
  ],
  components: { staff: onStaffComponent },
})
