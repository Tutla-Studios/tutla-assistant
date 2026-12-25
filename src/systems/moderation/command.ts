/** /mod and the text commands like !!warn: cases, warnings, mutes, kicks and bans. */
import { ChannelType, SlashCommandSubcommandGroupBuilder, type ChatInputCommandInteraction, type Guild, type GuildMember, type Message, type User } from 'discord.js'
import { defineCommand, named, required, serverSlash, subcommand, type CommandMeta, type PrefixCommand, type PrefixContext } from '@/bot/command'
import { field, infoEmbed } from '@/bot/helpers/embeds'
import { CommandError } from '@/bot/helpers/errors'
import { NO_PINGS } from '@/bot/helpers/replies'
import { parseDuration, targetUser, usageError } from '@/bot/helpers/args'
import { inServer } from '@/systems/shared/command'
import { staffCheck } from '@/systems/staff/staff'
import type { StaffPermission } from '@/systems/staff/permissions'
import { addTools, runTool, TOOL_META } from './tools'
import { activeWarnings, addCaseNote, hasCases, caseEmbed, caseView, changeDuration, clearWarnings, editReason, findCase, modSetup, pardon, punish, searchCases, setProof } from './cases'
import { lockAll, lockChannel, slowmode } from './channels'
import { askMass, MASS_TYPES, massTargets, type MassFilter, type MassType } from './mass'
import { makeReport, setReportBlock } from './reports'
import { keepDraft, reviewButton, reviewModal } from './review'
import { CASE_TYPES, spellDuration, type CaseType, type CaseView, type Evidence, type Punishment } from './types'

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
  proof: { staff: 'note', discord: ['ModerateMembers'] },
  casenote: { staff: 'note', discord: ['ModerateMembers'] },
  clearwarns: { staff: 'pardon', discord: ['ManageGuild'] },
  'channel lock': { staff: 'lock', discord: ['ManageChannels'] },
  'channel unlock': { staff: 'lock', discord: ['ManageChannels'] },
  'channel lockall': { staff: 'lock', discord: ['ManageChannels'] },
  'channel unlockall': { staff: 'lock', discord: ['ManageChannels'] },
  'channel slowmode': { staff: 'lock', discord: ['ManageChannels'] },
  'mass ban': { staff: 'mass', discord: ['BanMembers'] },
  'mass kick': { staff: 'mass', discord: ['KickMembers'] },
  'mass mute': { staff: 'mass', discord: ['ModerateMembers'] },
  'mass warn': { staff: 'mass', discord: ['ModerateMembers'] },
  reportblock: { staff: 'reports', discord: ['ManageGuild'] },
}

/** The cases feature and reports need server premium. Punishing doesn't. */
const CASE_FEATURE = new Set(['case', 'cases', 'pardon', 'duration', 'reason', 'proof', 'casenote', 'reportblock'])

const meta = (sub: string, help: string, example?: string): CommandMeta => ({
  help, example, permissions: NEEDS[sub].discord, staffPermission: NEEDS[sub].staff, ...(CASE_FEATURE.has(sub) ? { premium: 'server' as const } : {}),
})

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

function confirmation(c: CaseView, warnings?: number, numbered = true) {
  const done = { warn: 'warned', mute: 'muted', unmute: 'unmuted', kick: 'kicked', softban: 'softbanned', tempban: 'banned', ban: 'banned', unban: 'unbanned', note: 'noted' }[c.type]
  const extra = [c.duration && `for ${spellDuration(c.duration)}`, c.status === 'pending' && '(waiting for a second staff member)'].filter(Boolean).join(' ')
  return `**${c.userName}** was ${done}${extra ? ` ${extra}` : ''}.${numbered ? ` Case ${c.number}` : ''}${c.reason ? `${numbered ? ':' : ''} ${c.reason}` : ''}${warnings !== undefined && c.type === 'warn' ? ` · ${warnings} active warning${warnings === 1 ? '' : 's'}` : ''}`
}

async function act(guild: Guild, type: CaseType, user: User, moderator: GuildMember, reason: string, duration: number | null, evidence: Evidence, proofMessage: Message | null = null): Promise<string> {
  const settings = await enabled(guild)
  const c = await punish(guild, { type, user, moderator, reason, duration, evidence, proofMessage })
  return confirmation(c, type === 'warn' ? await activeWarnings(guild.id, user.id, settings.warnExpiryDays) : undefined, await hasCases(guild))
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
      const { user, args: given } = await targetUser(ctx).catch(() => { throw usageError(ctx, command, 'Mention a member, give their ID, or reply to one of their messages.') })
      // "-r" at the end: check it in a form first.
      const review = given.at(-1)?.toLowerCase() === '-r'
      const args = review ? given.slice(0, -1) : given
      const { duration, reason } = lengthAndReason(args, false)
      // "!!ban @user 7d" is a temporary ban.
      const kind: CaseType = type === 'ban' && duration ? 'tempban' : type
      // The message replied to is the evidence, when it is theirs.
      const proofMessage = ctx.replied?.author.id === user.id ? ctx.replied : null
      const evidence = evidenceOf(proofMessage)
      if (review || (kind !== 'note' && kind !== 'unban' && kind !== 'unmute' && settings.perType[kind as Punishment]?.review)) {
        const id = keepDraft({ guildId: ctx.message.guildId, moderatorId: ctx.member.id, type: kind, userId: user.id, userName: user.username, reason, duration, evidence, proof: proofMessage ? { channelId: proofMessage.channelId, messageId: proofMessage.id } : undefined })
        await ctx.reply(reviewButton(id, { guildId: ctx.message.guildId, moderatorId: ctx.member.id, type: kind, userId: user.id, userName: user.username, reason, duration, evidence, until: 0 }))
        return
      }
      if (kind === 'tempban' && !duration && !settings.perType.tempban.minutes) throw usageError(ctx, command, 'A temporary ban needs a length, like 7d.')
      const text = await act(ctx.message.guild, kind, user, ctx.member, reason, duration, evidence, proofMessage)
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
const proofCommand: PrefixCommand = {
  usage: 'proof <case> <link or text>',
  aliases: ['setproof'],
  subcommand: 'proof',
  run: async (ctx) => {
    await enabled(ctx.message.guild)
    const files = [...ctx.message.attachments.values()].map((a) => a.url)
    const proof = [ctx.args.slice(1).join(' '), ...files].filter(Boolean).join('\n')
    if (!proof) throw usageError(ctx, proofCommand, 'Give a link, some text, or attach a screenshot.')
    const c = await setProof(ctx.message.guild, number(ctx, proofCommand), proof)
    await ctx.reply(`Case ${c.number} has proof now.`)
  },
}
const caseNoteCommand: PrefixCommand = {
  usage: 'casenote <case> <note>',
  aliases: ['cnote'],
  subcommand: 'casenote',
  run: async (ctx) => {
    await enabled(ctx.message.guild)
    if (ctx.args.length < 2) throw usageError(ctx, caseNoteCommand)
    const c = await addCaseNote(ctx.message.guild, number(ctx, caseNoteCommand), { id: ctx.member.id, name: ctx.member.displayName }, ctx.args.slice(1).join(' '))
    await ctx.reply(`Case ${c.number} has ${c.notes.length} note${c.notes.length === 1 ? '' : 's'} now.`)
  },
}
const clearWarnsCommand: PrefixCommand = {
  usage: 'clearwarns <member> [reason]',
  aliases: ['unwarnall'],
  subcommand: 'clearwarns',
  run: async (ctx) => {
    await enabled(ctx.message.guild)
    const { user, args } = await targetUser(ctx)
    const n = await clearWarnings(ctx.message.guild, user.id, ctx.member, args.join(' '))
    await ctx.reply(`${n} warning${n === 1 ? '' : 's'} of **${user.username}** cleared.`)
  },
}

/** "#general" or the channel it was written in. */
function channelArg(ctx: PrefixContext) {
  const id = ctx.args[0]?.match(/^<#(\d+)>$|^(\d{15,21})$/)
  const channel = id ? ctx.message.guild.channels.cache.get(id[1] ?? id[2]) ?? null : ctx.message.channel
  return { channel, args: id ? ctx.args.slice(1) : ctx.args }
}

const locking = (on: boolean, all: boolean): PrefixCommand => ({
  usage: `${on ? '' : 'un'}lock${all ? 'all' : ' [channel]'} [reason]`,
  subcommand: `channel ${on ? '' : 'un'}lock${all ? 'all' : ''}`,
  run: async (ctx) => {
    await enabled(ctx.message.guild)
    if (all) return void (await ctx.reply(await lockAll(ctx.message.guild, on, ctx.member, ctx.rest)))
    const { channel, args } = channelArg(ctx)
    const text = await lockChannel(ctx.message.guild, channel, on, ctx.member, args.join(' '))
    if (channel?.id !== ctx.message.channelId) await ctx.reply(text)
  },
})
const slowmodeCommand: PrefixCommand = {
  usage: 'slowmode [channel] <seconds|5m|off>',
  aliases: ['slow'],
  subcommand: 'channel slowmode',
  run: async (ctx) => {
    await enabled(ctx.message.guild)
    const { channel, args } = channelArg(ctx)
    const raw = args[0]?.toLowerCase()
    const seconds = raw === 'off' || raw === '0' ? 0 : raw && /^\d+$/.test(raw) ? Number(raw) : raw ? Math.round((parseDuration(raw) ?? -1000) / 1000) : -1
    if (seconds < 0) throw usageError(ctx, slowmodeCommand)
    await ctx.reply(await slowmode(channel, seconds, ctx.member))
  },
}

/** massban, nameban, timeban and the same for kick, mute and warn. */
function massCommand(type: MassType, by: 'mass' | 'name' | 'time'): PrefixCommand {
  const usage = by === 'mass' ? `mass${type} <members…> [reason]` : by === 'name' ? `name${type} <text in name> [reason]` : `time${type} <joined within, like 10m> [reason]`
  const command: PrefixCommand = {
    usage,
    subcommand: `mass ${type}`,
    run: async (ctx) => {
      await enabled(ctx.message.guild)
      const filter: MassFilter = {}
      let rest: string[]
      if (by === 'mass') {
        const ids = ctx.args.filter((a) => /^(<@!?)?\d{15,21}>?$/.test(a))
        filter.ids = ids
        rest = ctx.args.slice(ids.length)
      } else if (by === 'name') {
        filter.name = ctx.args[0]
        rest = ctx.args.slice(1)
      } else {
        filter.joinedWithin = ctx.args[0] ? parseDuration(ctx.args[0]) ?? undefined : undefined
        if (!filter.joinedWithin) throw usageError(ctx, command, 'Give how long ago they joined, like 10m.')
        rest = ctx.args.slice(1)
      }
      if (!filter.ids?.length && !filter.name && !filter.joinedWithin) throw usageError(ctx, command)
      const ids = await massTargets(ctx.message.guild, ctx.member, filter)
      await ctx.reply(askMass(ctx.message.guild, ctx.member, type, ids, rest.join(' '), null))
    },
  }
  return command
}

const reportCommand: PrefixCommand = {
  usage: 'report <member> <reason>',
  run: async (ctx) => {
    const { user, args } = await targetUser(ctx).catch(() => { throw usageError(ctx, reportCommand, 'Mention who you report, or reply to their message.') })
    const message = ctx.replied?.author.id === user.id ? ctx.replied : null
    const answer = await makeReport(ctx.message.guild, ctx.member, user, args.join(' '), message)
    // The report stays private: the message is deleted, and they are told in a direct message.
    await ctx.message.delete().catch(() => null)
    await ctx.member.send(answer).catch(() => null)
  },
}
const reportBlockCommand: PrefixCommand = {
  usage: 'reportblock <member>',
  aliases: ['report-blacklist'],
  subcommand: 'reportblock',
  run: async (ctx) => {
    const { user } = await targetUser(ctx)
    const { settings } = await modSetup(ctx.message.guildId)
    const blocked = !settings.reports.blocked.includes(user.id)
    await setReportBlock(ctx.message.guildId, user.id, blocked)
    await ctx.reply(blocked ? `**${user.username}** can't make reports anymore.` : `**${user.username}** can make reports again.`)
  },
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
const withReview = <T extends ReturnType<typeof subcommand>>(s: T) => s.addBooleanOption(named('review', 'Check the reason and length in a form before it is done'))
const withPunish = (s: ReturnType<typeof subcommand>) => withReview(withReason(s))
const inChannel = (s: ReturnType<typeof subcommand>) => s.addChannelOption((o) => o.setName('channel').setDescription('Which channel. This one if left out').addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement, ChannelType.GuildForum, ChannelType.GuildVoice, ChannelType.GuildStageVoice))

const channelGroup = new SlashCommandSubcommandGroupBuilder().setName('channel').setDescription('Lock channels and set slowmode')
  .addSubcommand(inChannel(subcommand('lock', 'Stop members from talking in a channel')).addStringOption(named('reason', 'Why')))
  .addSubcommand(inChannel(subcommand('unlock', 'Let members talk in a channel again')).addStringOption(named('reason', 'Why')))
  .addSubcommand(subcommand('lockall', 'Lock all channels set for it, or every text channel').addStringOption(named('reason', 'Why')))
  .addSubcommand(subcommand('unlockall', 'Unlock the channels lockall locked').addStringOption(named('reason', 'Why')))
  .addSubcommand(inChannel(subcommand('slowmode', 'Set how often members may write').addStringOption(required('length', 'Like 10s, 5m, or off'))))

const massSub = (type: MassType) => subcommand(type, `${type[0].toUpperCase()}${type.slice(1)} many members at once`)
  .addStringOption(named('members', 'Mentions or IDs, with spaces between them'))
  .addStringOption(named('name', 'Everyone whose name contains this'))
  .addStringOption(named('created', 'Accounts made within, like 1d'))
  .addStringOption(named('joined', 'Joined within, like 10m'))
  .addStringOption(named('reason', 'Why'))
const massGroup = MASS_TYPES.reduce((g, t) => g.addSubcommand(t === 'mute' ? massSub(t).addStringOption(named('length', 'How long, like 1h')) : massSub(t)), new SlashCommandSubcommandGroupBuilder().setName('mass').setDescription('Punish many members at once'))

/** A form to check it first: before the command answers, because a form has to be the first answer. */
async function maybeReview(ctx: ChatInputCommandInteraction, sub: string): Promise<boolean> {
  if (!ctx.inCachedGuild() || !['warn', 'mute', 'kick', 'softban', 'tempban', 'ban'].includes(sub)) return false
  const { settings } = await modSetup(ctx.guildId)
  if (!ctx.options.getBoolean('review') && !settings.perType[sub as Punishment].review) return false
  const user = ctx.options.getUser('member', true)
  const raw = ctx.options.getString('length')
  const ms = raw ? parseDuration(raw) : null
  const draft = { guildId: ctx.guildId, moderatorId: ctx.user.id, type: sub as CaseType, userId: user.id, userName: user.username, reason: ctx.options.getString('reason') ?? '', duration: ms ? Math.round(ms / 1000) : null, evidence: {} }
  const id = keepDraft(draft)
  await ctx.showModal(reviewModal(id, { ...draft, until: 0 }))
  return true
}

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
    proof: meta('proof', 'Adds proof to a case: a link, text or a screenshot.'),
    casenote: meta('casenote', 'Adds a note of staff to a case.'),
    clearwarns: meta('clearwarns', 'Clears all active warnings of a member.'),
    'channel lock': meta('channel lock', 'Locks a channel so members can\'t write in it.'),
    'channel unlock': meta('channel unlock', 'Unlocks a channel.'),
    'channel lockall': meta('channel lockall', 'Locks every channel set for it, or every text channel.'),
    'channel unlockall': meta('channel unlockall', 'Unlocks what lockall locked.'),
    'channel slowmode': meta('channel slowmode', 'Sets slowmode in a channel.'),
    'mass ban': meta('mass ban', 'Bans many members at once: by ID, a word in their name, or how new they are.'),
    'mass kick': meta('mass kick', 'Kicks many members at once.'),
    'mass mute': meta('mass mute', 'Mutes many members at once.'),
    'mass warn': meta('mass warn', 'Warns many members at once.'),
    reportblock: meta('reportblock', 'Stops a member from making reports, or lets them again.'),
  },
  data: addTools(serverSlash('mod', 'Moderation with cases'))
    .addSubcommand(withPunish(withTarget('warn', 'Warn a member')))
    .addSubcommand(withTarget('note', 'Add a note about a member').addStringOption(required('note', 'The note')))
    .addSubcommand(withPunish(withLength(withTarget('mute', 'Mute a member'), false)))
    .addSubcommand(withReason(withTarget('unmute', 'Unmute a member')))
    .addSubcommand(withPunish(withTarget('kick', 'Kick a member')))
    .addSubcommand(withPunish(withTarget('softban', 'Kick a member and delete their messages')))
    .addSubcommand(withPunish(withLength(withTarget('tempban', 'Ban a member for a while'), false)))
    .addSubcommand(withPunish(withTarget('ban', 'Ban a member')))
    .addSubcommand(withReason(withTarget('unban', 'Unban someone')))
    .addSubcommand(subcommand('pardon', 'Take a case back').addIntegerOption(required('case', 'Number of the case', { min: 1 })).addStringOption(named('reason', 'Why')))
    .addSubcommand(subcommand('duration', 'Change how long a case lasts').addIntegerOption(required('case', 'Number of the case', { min: 1 })).addStringOption(required('length', 'How long from when it began, like 3d')))
    .addSubcommand(subcommand('reason', 'Change the reason of a case').addIntegerOption(required('case', 'Number of the case', { min: 1 })).addStringOption(required('reason', 'The new reason')))
    .addSubcommand(subcommand('case', 'Show a case').addIntegerOption(required('case', 'Number of the case', { min: 1 })))
    .addSubcommand(subcommand('cases', 'Show cases').addUserOption(named('member', 'Whose cases')))
    .addSubcommand(subcommand('proof', 'Add proof to a case').addIntegerOption(required('case', 'Number of the case', { min: 1 })).addStringOption(named('text', 'A link or what it shows')).addAttachmentOption((o) => o.setName('screenshot').setDescription('A screenshot')))
    .addSubcommand(subcommand('casenote', 'Add a note to a case').addIntegerOption(required('case', 'Number of the case', { min: 1 })).addStringOption(required('note', 'The note')))
    .addSubcommand(withReason(withTarget('clearwarns', 'Clear all active warnings of a member')))
    .addSubcommand(withTarget('reportblock', 'Stop a member from making reports, or let them again'))
    .addSubcommandGroup(channelGroup)
    .addSubcommandGroup(massGroup),

  execute: async (interaction) => {
    if (interaction.inCachedGuild() && interaction.options.getSubcommand() in TOOL_META && !interaction.options.getSubcommandGroup()) return runTool(interaction, interaction.options.getSubcommand())
    if (await maybeReview(interaction, interaction.options.getSubcommand())) return
    const group = interaction.options.getSubcommandGroup()
    return inServer(interaction, async (ctx, sub) => {
      const guild = ctx.guild
      const reply = (content: string) => ctx.editReply({ content, allowedMentions: NO_PINGS })
      const length = (needed: boolean) => {
        const raw = ctx.options.getString('length')
        if (!raw) return null
        const ms = parseDuration(raw)
        if (!ms && needed) throw new CommandError('Write the length like 30m, 1d or 2w.')
        return ms ? Math.round(ms / 1000) : null
      }
      if (group === 'channel') {
        await enabled(guild)
        const channel = ctx.options.getChannel('channel') ?? ctx.channel
        const why = ctx.options.getString('reason') ?? ''
        switch (sub) {
          case 'lock': return reply(await lockChannel(guild, channel, true, ctx.member, why))
          case 'unlock': return reply(await lockChannel(guild, channel, false, ctx.member, why))
          case 'lockall': return reply(await lockAll(guild, true, ctx.member, why))
          case 'unlockall': return reply(await lockAll(guild, false, ctx.member, why))
          case 'slowmode': {
            const raw = ctx.options.getString('length', true).toLowerCase()
            const seconds = raw === 'off' || raw === '0' ? 0 : /^\d+$/.test(raw) ? Number(raw) : Math.round((parseDuration(raw) ?? -1000) / 1000)
            if (seconds < 0) throw new CommandError('Write the length like 10s, 5m, or off.')
            return reply(await slowmode(channel, seconds, ctx.member))
          }
        }
      }
      if (group === 'mass') {
        await enabled(guild)
        const within = (name: string) => {
          const raw = ctx.options.getString(name)
          return raw ? parseDuration(raw) ?? (() => { throw new CommandError(`Write "${name}" like 10m or 1d.`) })() : undefined
        }
        const ids = await massTargets(guild, ctx.member, { ids: ctx.options.getString('members')?.split(/[\s,]+/), name: ctx.options.getString('name') ?? undefined, createdWithin: within('created'), joinedWithin: within('joined') })
        return ctx.editReply(askMass(guild, ctx.member, sub as MassType, ids, ctx.options.getString('reason') ?? '', sub === 'mute' ? length(false) : null))
      }
      switch (sub) {
        case 'warn': case 'mute': case 'unmute': case 'kick': case 'softban': case 'tempban': case 'ban': case 'unban': case 'note': {
          const user = ctx.options.getUser('member', true)
          const reason = (sub === 'note' ? ctx.options.getString('note') : ctx.options.getString('reason')) ?? ''
          const text = await act(guild, sub, user, ctx.member, reason, length(false), {})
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
        case 'proof': {
          await enabled(guild)
          const proof = [ctx.options.getString('text'), ctx.options.getAttachment('screenshot')?.url].filter(Boolean).join('\n')
          if (!proof) throw new CommandError('Give a link, some text or a screenshot.')
          const c = await setProof(guild, ctx.options.getInteger('case', true), proof)
          return reply(`Case ${c.number} has proof now.`)
        }
        case 'casenote': {
          await enabled(guild)
          const c = await addCaseNote(guild, ctx.options.getInteger('case', true), { id: ctx.member.id, name: ctx.member.displayName }, ctx.options.getString('note', true))
          return reply(`Case ${c.number} has ${c.notes.length} note${c.notes.length === 1 ? '' : 's'} now.`)
        }
        case 'clearwarns': {
          await enabled(guild)
          const user = ctx.options.getUser('member', true)
          const n = await clearWarnings(guild, user.id, ctx.member, ctx.options.getString('reason') ?? '')
          return reply(`${n} warning${n === 1 ? '' : 's'} of **${user.username}** cleared.`)
        }
        case 'reportblock': {
          const user = ctx.options.getUser('member', true)
          const blocked = !(await modSetup(guild.id)).settings.reports.blocked.includes(user.id)
          await setReportBlock(guild.id, user.id, blocked)
          return reply(blocked ? `**${user.username}** can't make reports anymore.` : `**${user.username}** can make reports again.`)
        }
      }
    })
  },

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
    proof: proofCommand,
    casenote: caseNoteCommand,
    clearwarns: clearWarnsCommand,
    lock: locking(true, false),
    unlock: locking(false, false),
    lockall: locking(true, true),
    unlockall: locking(false, true),
    slowmode: slowmodeCommand,
    ...Object.fromEntries(MASS_TYPES.flatMap((t) => [[`mass${t}`, massCommand(t, 'mass')], [`name${t}`, massCommand(t, 'name')], [`time${t}`, massCommand(t, 'time')]])),
    report: reportCommand,
    reportblock: reportBlockCommand,
  },
})
