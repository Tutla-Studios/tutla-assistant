/** /support and !!support <name> [@member]: send a saved support message. */
import { MessageFlags, type GuildMember } from 'discord.js'
import { defineCommand, named, required, serverSlash, type PrefixCommand } from '@/bot/command'
import { CommandError } from '@/bot/helpers/errors'
import { targetMember, usageError } from '@/bot/helpers/args'
import { assertInServer, suggest } from '@/systems/shared/command'
import { trackSafely } from '@/systems/staff/stats'
import { countUse, findTopic, maySend, supportTopics, topicMessage } from './support'
import type { SupportTopicView } from './types'

async function usable(member: GuildMember, name: string): Promise<SupportTopicView> {
  const topic = await findTopic(member.guild.id, name)
  if (!topic) {
    const names = (await supportTopics(member.guild.id)).map((t) => t.name)
    throw new CommandError(names.length ? `There is no support message "${name}". There are: ${names.slice(0, 30).join(', ')}` : 'This server has no support messages yet. Admins make them in the dashboard, under Support.')
  }
  if (!(await maySend(member, topic))) throw new CommandError("You can't send that support message.")
  return topic
}

const supportText: PrefixCommand = {
  usage: 'support <name> [member]',
  aliases: ['faq'],
  run: async (ctx) => {
    const name = ctx.args[0]
    if (!name) {
      const names = (await supportTopics(ctx.message.guildId)).map((t) => t.name)
      throw usageError(ctx, supportText, names.length ? `Support messages: ${names.slice(0, 30).join(', ')}` : undefined)
    }
    const topic = await usable(ctx.member, name)
    // A member mentioned after the name, or the author of the message replied to.
    const target = ctx.args.length > 1 || ctx.replied ? await targetMember({ ...ctx, args: ctx.args.slice(1) }).then((t) => t.member).catch(() => null) : null
    const built = topicMessage(ctx.message.guild, topic, ctx.member, target, ctx.message.channel)
    if (topic.hidden) {
      const to = target ?? ctx.member
      const sent = await to.send(built).then(() => true).catch(() => false)
      if (!sent) await ctx.reply(`I couldn't send it to ${to.displayName} in a direct message.`)
    } else if (ctx.replied && target?.id === ctx.replied.author.id) {
      await ctx.replied.reply(built)
    } else if (ctx.message.channel.isSendable()) {
      await ctx.message.channel.send(built)
    }
    if (topic.deleteCommand) await ctx.message.delete().catch(() => null)
    void countUse(topic)
    trackSafely(ctx.message.guild, ctx.member, 'support')
  },
}

export default defineCommand({
  category: 'Server',
  scope: 'Global',
  help: 'Sends a support message the server saved, like its rules or how to apply, to the channel or to a member.',
  example: '/support',
  data: serverSlash('support', 'Send a saved support message')
    .addStringOption((o) => required('name', 'Which one')(o).setAutocomplete(true).setMaxLength(100))
    .addUserOption(named('member', 'Who it is for. They get pinged'))
    .addBooleanOption(named('private', 'Only you see it')),

  async execute(ctx) {
    assertInServer(ctx)
    const topic = await usable(ctx.member, ctx.options.getString('name', true))
    const target = ctx.options.getMember('member')
    const hidden = ctx.options.getBoolean('private') ?? (topic.hidden && !target)
    const built = topicMessage(ctx.guild, topic, ctx.member, target, ctx.channel)
    // A public answer comes from the bot itself, so it doesn't show who asked for it.
    await ctx.reply(hidden ? { ...built, flags: MessageFlags.Ephemeral } : built)
    void countUse(topic)
    trackSafely(ctx.guild, ctx.member, 'support')
  },

  async autocomplete(ctx) {
    if (!ctx.inCachedGuild()) return ctx.respond([])
    const topics = await supportTopics(ctx.guildId)
    const allowed = []
    for (const t of topics) if (await maySend(ctx.member, t)) allowed.push({ name: t.description ? `${t.name}: ${t.description}` : t.name, value: t.name })
    await suggest(ctx, allowed)
  },

  prefix: { support: supportText },
})

