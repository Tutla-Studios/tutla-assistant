/** /mod and the text commands like !!warn: cases, warnings, mutes, kicks and bans. */
import type { Guild, GuildMember, Message, User } from 'discord.js'
import { defineCommand, named, required, serverSlash, subcommand, type CommandMeta, type PrefixCommand, type PrefixContext } from '@/bot/command'
import { field, infoEmbed } from '@/bot/helpers/embeds'
import { CommandError } from '@/bot/helpers/errors'
import { NO_PINGS } from '@/bot/helpers/replies'
import { parseDuration, targetUser, usageError } from '@/bot/helpers/args'
import { inServer } from '@/systems/shared/command'
import { staffCheck } from '@/systems/staff/staff'
import type { StaffPermission } from '@/systems/staff/permissions'
import { addTools, runTool, TOOL_META } from './tools'
import { activeWarnings, caseEmbed, caseView, changeDuration, editReason, findCase, modSetup, pardon, punish, searchCases } from './cases'
import { CASE_TYPES, spellDuration, type CaseType, type CaseView, type Evidence } from './types'

/** What each action needs: a staff permission, or else a Discord permission. */
const NEEDS: Record<string, { staff: StaffPermission; discord: CommandMeta['permissions'] }> = {
  warn: { staff: 'warn', discord: ['ModerateMembers'] },
  note: { staff: 'note', discord: ['ModerateMembers'] },
  mute: { staff: 'mute', discord: ['ModerateMembers'] },
  unmute: { staff: 'mute', discord: ['ModerateMembers'] },
  kick: { staff: 'kick', discord: ['KickMembers'] },
  softban: { staff: 'kick', discord: ['BanMembers'] },
  tempban: { staff: 'ban', discord: ['BanMembers'] },
  ban: { staff: 'ban', discord: ['BanMembers'] },
  unban: { staff: 'ban', discord: ['BanMembers'] },
  pardon: { staff: 'pardon', discord: ['ManageGuild'] },
  duration: { staff: 'extend', discord: ['ManageGuild'] },
  reason: { staff: 'editReason', discord: ['ManageGuild'] },
  case: { staff: 'warn', discord: ['ModerateMembers'] },
  cases: { staff: 'warn', discord: ['ModerateMembers'] },
}

const meta = (sub: string, help: string, example?: string): CommandMeta => ({ help, example, permissions: NEEDS[sub].discord, staffPermission: NEEDS[sub].staff })

async function enabled(guild: Guild) {
  const { settings } = await modSetup(guild.id)
  if (!settings.enabled) throw new CommandError('Moderation is turned off here. An admin can turn it on in the dashboard, under Moderation settings.')
  return settings
}

/** What a moderator replied to, kept with the case. */
function evidenceOf(message: Message | null): Evidence {
  if (!message) return {}
  return { content: message.content.slice(0, 1500) || undefined, attachments: [...message.attachments.values()].map((a) => a.url).slice(0, 5), messageUrl: message.url }
}

function confirmation(c: CaseView, warnings?: number) {
  const done = { warn: 'warned', mute: 'muted', unmute: 'unmuted', kick: 'kicked', softban: 'softbanned', tempban: 'banned', ban: 'banned', unban: 'unbanned', note: 'noted' }[c.type]
  const extra = [c.duration && `for ${spellDuration(c.duration)}`, c.status === 'pending' && '(waiting for a second staff member)'].filter(Boolean).join(' ')
  return `**${c.userName}** was ${done}${extra ? ` ${extra}` : ''}. Case ${c.number}${c.reason ? `: ${c.reason}` : ''}${warnings !== undefined && c.type === 'warn' ? ` · ${warnings} active warning${warnings === 1 ? '' : 's'}` : ''}`
}

async function act(guild: Guild, type: CaseType, user: User, moderator: GuildMember, reason: string, duration: number | null, evidence: Evidence): Promise<string> {
  const settings = await enabled(guild)
  const c = await punish(guild, { type, user, moderator, reason, duration, evidence })
  return confirmation(c, type === 'warn' ? await activeWarnings(guild.id, user.id, settings.warnExpiryDays) : undefined)
}

/** The cases of a member, or the latest ones. Staff without "see every case" only see their own. */
async function caseList(guild: Guild, viewer: GuildMember, user: User | null, page = 0) {
  await enabled(guild)
  const all = await staffCheck(viewer, 'viewCases')
  const { cases, total } = await searchCases(guild.id, { user: user?.id, page, onlyBy: all ? null : viewer.id })
  const embed = infoEmbed(user ? `Cases of ${user.username}` : 'Latest cases')
  if (user) embed.setDescription(`Active warnings: **${await activeWarnings(guild.id, user.id, (await modSetup(guild.id)).settings.warnExpiryDays)}**${all ? '' : '\nOnly the cases you made.'}`)
  for (const c of cases.slice(0, 10)) {
    embed.addFields(field(`#${c.number} · ${CASE_TYPES[c.type]}${c.status !== 'active' ? ` (${c.status})` : ''}`, `${user ? '' : `<@${c.userId}> · `}${c.reason || 'No reason'} · by ${c.moderatorName} · <t:${Math.floor(Date.parse(c.createdAt) / 1000)}:R>`.slice(0, 1024), false))
  }
  if (!cases.length) embed.setDescription(`${embed.data.description ?? ''}\nNo cases.`.trim())
  embed.setFooter({ text: `${total} case${total === 1 ? '' : 's'}` })
  return embed
}

async function oneCase(guild: Guild, viewer: GuildMember, number: number) {
  await enabled(guild)
  const c = await findCase(guild.id, number)
  if (c.moderatorId !== viewer.id && !(await staffCheck(viewer, 'viewCases'))) throw new CommandError('You can only see the cases you made.')
  return caseEmbed(caseView(c))
}

// ── text commands ───────────────────────────────────────────────────────────

/** "!!mute @user 1h spam": a length first, when the action has one. */
function lengthAndReason(args: string[], needed: boolean): { duration: number | null; reason: string } {
  const duration = args[0] ? parseDuration(args[0]) : null
  if (needed && !duration) return { duration: null, reason: args.join(' ') }
  return duration ? { duration: Math.round(duration / 1000), reason: args.slice(1).join(' ') } : { duration: null, reason: args.join(' ') }
}

function punishing(type: CaseType, usage: string, aliases: string[] = []): PrefixCommand {
  const command: PrefixCommand = {
    usage,
    aliases,
    subcommand: type,
    run: async (ctx: PrefixContext) => {
      const settings = await enabled(ctx.message.guild)
      const { user, args } = await targetUser(ctx).catch(() => { throw usageError(ctx, command, 'Mention a member, give their ID, or reply to one of their messages.') })
      const { duration, reason } = lengthAndReason(args, type === 'tempban')
      if (type === 'tempban' && !duration) throw usageError(ctx, command, 'A temporary ban needs a length, like 7d.')
      // The message replied to is the evidence, when it is theirs.
      const evidence = ctx.replied?.author.id === user.id ? evidenceOf(ctx.replied) : {}
      // "!!ban @user 7d" is a temporary ban.
      const text = await act(ctx.message.guild, type === 'ban' && duration ? 'tempban' : type, user, ctx.member, reason, duration, evidence)
      if (settings.deleteCommand) await ctx.message.delete().catch(() => null)
      if (settings.publicReply || !settings.deleteCommand) {
        if (settings.deleteCommand && ctx.message.channel.isSendable()) await ctx.message.channel.send({ content: text, allowedMentions: NO_PINGS })
        else await ctx.reply(text)
      }
    },
  }
  return command
}

const number = (ctx: PrefixContext, usage: PrefixCommand) => {
  const n = Number(ctx.args[0]?.replace(/^#/, ''))
  if (!Number.isInteger(n)) throw usageError(ctx, usage, 'Give the number of a case.')
  return n
}

const pardonCommand: PrefixCommand = {
  usage: 'pardon <case> [reason]',
  aliases: ['unwarn'],
  subcommand: 'pardon',
  run: async (ctx) => {
    await enabled(ctx.message.guild)
    const c = await pardon(ctx.message.guild, number(ctx, pardonCommand), ctx.member, ctx.args.slice(1).join(' '))
    await ctx.reply(`Case ${c.number} was pardoned.`)
  },
}
const durationCommand: PrefixCommand = {
  usage: 'duration <case> <length>',
  aliases: ['extend'],
  subcommand: 'duration',
  run: async (ctx) => {
    await enabled(ctx.message.guild)
    const ms = ctx.args[1] ? parseDuration(ctx.args[1]) : null
    if (!ms) throw usageError(ctx, durationCommand, 'Give a length, like 3d.')
    const c = await changeDuration(ctx.message.guild, number(ctx, durationCommand), Math.round(ms / 1000))
    await ctx.reply(`Case ${c.number} now lasts ${spellDuration(c.duration)}.`)
  },
}
const reasonCommand: PrefixCommand = {
  usage: 'reason <case> <reason>',
  subcommand: 'reason',
  run: async (ctx) => {
    await enabled(ctx.message.guild)
    if (ctx.args.length < 2) throw usageError(ctx, reasonCommand)
    const c = await editReason(ctx.message.guild, number(ctx, reasonCommand), ctx.args.slice(1).join(' '))
    await ctx.reply(`The reason of case ${c.number} is now: ${c.reason}`)
  },
}
const caseCommand: PrefixCommand = {
  usage: 'case <number>',
  subcommand: 'case',
  run: async (ctx) => void (await ctx.reply({ embeds: [await oneCase(ctx.message.guild, ctx.member, number(ctx, caseCommand))] })),
}
const casesCommand: PrefixCommand = {
  usage: 'cases [member]',
  subcommand: 'cases',
  run: async (ctx) => {
    const user = ctx.args.length || ctx.replied ? (await targetUser(ctx)).user : null
    await ctx.reply({ embeds: [await caseList(ctx.message.guild, ctx.member, user)] })
  },
}

// ── slash command ───────────────────────────────────────────────────────────

const withTarget = (name: string, description: string) => subcommand(name, description).addUserOption(required('member', 'Who'))
const withReason = <T extends ReturnType<typeof subcommand>>(s: T) => s.addStringOption(named('reason', 'Why. A short name of a reason also works'))
const withLength = <T extends ReturnType<typeof subcommand>>(s: T, needed: boolean) => (needed ? s.addStringOption(required('length', 'How long, like 30m, 1d or 2w')) : s.addStringOption(named('length', 'How long, like 30m, 1d or 2w')))

export default defineCommand({
  category: 'Server',
  scope: 'Global',
  help: 'Warn, mute, kick and ban with reasons and evidence. Each one is a numbered case you can pardon or change. Also purges messages and gives roles.',
  subcommands: {
    ...TOOL_META,
    warn: meta('warn', 'Warns a member. Enough warnings set off the punishment rules.', '/mod warn'),
    note: meta('note', 'Adds a note about a member, which only staff see.'),
    mute: meta('mute', 'Mutes a member for a while.'),
    unmute: meta('unmute', 'Takes a mute away.'),
    kick: meta('kick', 'Kicks a member.'),
    softban: meta('softban', 'Kicks a member, and deletes their recent messages.'),
    tempban: meta('tempban', 'Bans a member for a while.'),
    ban: meta('ban', 'Bans a member, or anyone by their ID.'),
    unban: meta('unban', 'Takes a ban away.'),
    pardon: meta('pardon', 'Takes a case back. A mute or ban that is still on ends.'),
    duration: meta('duration', 'Changes how long a mute or ban lasts.'),
    reason: meta('reason', 'Changes the reason of a case.'),
    case: meta('case', 'Shows a case.'),
    cases: meta('cases', 'Shows the cases of a member, or the latest ones.'),
  },
  data: addTools(serverSlash('mod', 'Moderation with cases'))
    .addSubcommand(withReason(withTarget('warn', 'Warn a member')))
    .addSubcommand(withTarget('note', 'Add a note about a member').addStringOption(required('note', 'The note')))
    .addSubcommand(withReason(withLength(withTarget('mute', 'Mute a member'), false)))
    .addSubcommand(withReason(withTarget('unmute', 'Unmute a member')))
    .addSubcommand(withReason(withTarget('kick', 'Kick a member')))
    .addSubcommand(withReason(withTarget('softban', 'Kick a member and delete their messages')))
    .addSubcommand(withReason(withLength(withTarget('tempban', 'Ban a member for a while'), true)))
    .addSubcommand(withReason(withTarget('ban', 'Ban a member')))
    .addSubcommand(withReason(withTarget('unban', 'Unban someone')))
    .addSubcommand(subcommand('pardon', 'Take a case back').addIntegerOption(required('case', 'Number of the case', { min: 1 })).addStringOption(named('reason', 'Why')))
    .addSubcommand(subcommand('duration', 'Change how long a case lasts').addIntegerOption(required('case', 'Number of the case', { min: 1 })).addStringOption(required('length', 'How long from when it began, like 3d')))
    .addSubcommand(subcommand('reason', 'Change the reason of a case').addIntegerOption(required('case', 'Number of the case', { min: 1 })).addStringOption(required('reason', 'The new reason')))
    .addSubcommand(subcommand('case', 'Show a case').addIntegerOption(required('case', 'Number of the case', { min: 1 })))
    .addSubcommand(subcommand('cases', 'Show cases').addUserOption(named('member', 'Whose cases'))),

  execute: (interaction) =>
    interaction.inCachedGuild() && interaction.options.getSubcommand() in TOOL_META
      ? runTool(interaction, interaction.options.getSubcommand())
      : inServer(interaction, async (ctx, sub) => {
      const guild = ctx.guild
      const reply = (content: string) => ctx.editReply({ content, allowedMentions: NO_PINGS })
      const length = (needed: boolean) => {
        const raw = ctx.options.getString('length')
        if (!raw) return null
        const ms = parseDuration(raw)
        if (!ms && needed) throw new CommandError('Write the length like 30m, 1d or 2w.')
        return ms ? Math.round(ms / 1000) : null
      }
      switch (sub) {
        case 'warn': case 'mute': case 'unmute': case 'kick': case 'softban': case 'tempban': case 'ban': case 'unban': case 'note': {
          const user = ctx.options.getUser('member', true)
          const reason = (sub === 'note' ? ctx.options.getString('note') : ctx.options.getString('reason')) ?? ''
          const text = await act(guild, sub, user, ctx.member, reason, length(sub === 'tempban'), {})
          const settings = (await modSetup(guild.id)).settings
          await reply(text)
          if (settings.publicReply && sub !== 'note' && ctx.channel?.isSendable()) await ctx.channel.send({ content: text, allowedMentions: NO_PINGS }).catch(() => null)
          return
        }
        case 'pardon': {
          await enabled(guild)
          const c = await pardon(guild, ctx.options.getInteger('case', true), ctx.member, ctx.options.getString('reason') ?? '')
          return reply(`Case ${c.number} was pardoned.`)
        }
        case 'duration': {
          await enabled(guild)
          const c = await changeDuration(guild, ctx.options.getInteger('case', true), length(true)!)
          return reply(`Case ${c.number} now lasts ${spellDuration(c.duration)}.`)
        }
        case 'reason': {
          await enabled(guild)
          const c = await editReason(guild, ctx.options.getInteger('case', true), ctx.options.getString('reason', true))
          return reply(`The reason of case ${c.number} is now: ${c.reason}`)
        }
        case 'case': return ctx.editReply({ embeds: [await oneCase(guild, ctx.member, ctx.options.getInteger('case', true))], allowedMentions: NO_PINGS })
        case 'cases': return ctx.editReply({ embeds: [await caseList(guild, ctx.member, ctx.options.getUser('member'))], allowedMentions: NO_PINGS })
      }
    }),

  prefix: {
    warn: punishing('warn', 'warn <member> [reason]'),
    note: punishing('note', 'note <member> <note>'),
    mute: punishing('mute', 'mute <member> [length] [reason]', ['timeout']),
    unmute: punishing('unmute', 'unmute <member> [reason]'),
    kick: punishing('kick', 'kick <member> [reason]'),
    softban: punishing('softban', 'softban <member> [reason]'),
    tempban: punishing('tempban', 'tempban <member> <length> [reason]'),
    ban: punishing('ban', 'ban <member> [length] [reason]'),
    unban: punishing('unban', 'unban <user ID> [reason]'),
    pardon: pardonCommand,
    duration: durationCommand,
    reason: reasonCommand,
    case: caseCommand,
    cases: casesCommand,
  },
})
