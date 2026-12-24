/** /staff: scores, the leaderboard, leave, shifts, reviews, tasks, and moving someone on the ladder. */
import { SlashCommandSubcommandGroupBuilder, type Guild, type GuildMember } from 'discord.js'
import { defineCommand, named, required, serverSlash, subcommand, type PrefixContext } from '@/bot/command'
import { field, infoEmbed } from '@/bot/helpers/embeds'
import { CommandError } from '@/bot/helpers/errors'
import { NO_PINGS } from '@/bot/helpers/replies'
import { targetMember, usageError } from '@/bot/helpers/args'
import { inServer } from '@/systems/shared/command'
import { clockIn, clockOut, completeTask, endLoa, onDuty, review, startLoa } from './automation'
import { moveRank, rankRole } from './ladder'
import { listTasks, staffProfile, tasksFor } from './overview'
import { managesServer, staffCheck, staffMembers, staffSetup, staffStatus } from './staff'
import { scores, windowStart } from './stats'
import { METRICS, QUOTA_METRICS } from './types'

/** Only staff may use /staff. Throws otherwise. */
async function needStaff(member: GuildMember) {
  const status = await staffStatus(member)
  if (!status.staff) throw new CommandError('Only staff can use this.')
  return status
}

async function statsEmbed(guild: Guild, viewer: GuildMember, target: GuildMember) {
  const setup = await staffSetup(guild.id)
  if (!setup.settings.enabled) throw new CommandError('Staff management is turned off here. An admin can turn it on in the dashboard.')
  if (target.id !== viewer.id && !managesServer(viewer) && !(setup.settings.visibility.otherProfiles || (await staffCheck(viewer, 'viewStaff')))) {
    throw new CommandError("You can only see your own stats.")
  }
  const p = await staffProfile(guild, target.id)
  if (!p) throw new CommandError(`${target.displayName} isn't on the staff.`)
  const role = (id: string | null) => (id ? `<@&${id}>` : 'none')
  const shown = managesServer(viewer) ? Object.keys(METRICS) : setup.settings.visibility.metrics
  const counts = Object.entries(p.counts).filter(([k]) => shown.includes(k)).map(([k, v]) => `${METRICS[k] ?? k}: **${v}**`).join('\n')
  const embed = infoEmbed(`Staff stats of ${target.displayName}`)
    .setThumbnail(target.displayAvatarURL())
    .addFields(
      field('Rank', role(p.rankRoleId)),
      field(`Points (${setup.settings.window} days)`, `${p.points} (before: ${p.previous})`),
      field('Status', [p.onLoa && 'On leave', p.onDuty && 'On duty', p.onProbation && 'On probation', p.atRisk && '⚠️ Below the minimum'].filter(Boolean).join(', ') || 'Active'),
    )
  if (p.progress.keep) embed.addFields(field('To keep their rank', `${Math.min(p.points, p.progress.keep.needed)} / ${p.progress.keep.needed}`))
  if (p.progress.next.length) embed.addFields(field('Next', p.progress.next.map((n) => `${role(n.roleId)}: ${Math.min(p.points, n.needed)} / ${n.needed}`).join('\n'), false))
  if (p.progress.quota.length) embed.addFields(field('Quota this period', p.progress.quota.map((q) => `${q.done >= q.needed ? '✅' : '⬜'} ${QUOTA_METRICS[q.metric] ?? q.metric}: ${q.done} / ${q.needed}`).join('\n'), false))
  if (counts) embed.addFields(field('What they did', counts, false))
  if (p.badges.length) embed.addFields(field('Badges', p.badges.map((b) => b.label).join(', '), false))
  if (p.rating !== null) embed.addFields(field('Rating', `${p.rating} ★`))
  return embed
}

async function leaderboard(guild: Guild, viewer: GuildMember) {
  const setup = await staffSetup(guild.id)
  if (!setup.settings.enabled) throw new CommandError('Staff management is turned off here.')
  if (!setup.settings.visibility.leaderboard && !managesServer(viewer) && !(await staffCheck(viewer, 'viewStaff'))) throw new CommandError("The staff leaderboard isn't shown here.")
  const [members, points] = await Promise.all([staffMembers(guild), scores(guild.id, windowStart(setup.settings))])
  const ranked = members.map((m) => ({ m, p: points.get(m.id) ?? 0 })).sort((a, b) => b.p - a.p).slice(0, 20)
  const list = ranked.map((x, i) => `**${i + 1}.** ${x.m} · ${x.p} points${rankRole(setup, x.m) ? ` · <@&${rankRole(setup, x.m)!.roleId}>` : ''}`).join('\n')
  return infoEmbed(`Staff leaderboard (${setup.settings.window} days)`).setDescription(list || 'No staff yet.')
}

async function tasksEmbed(guild: Guild, member: GuildMember) {
  const mine = tasksFor(await listTasks(guild.id), member)
  const list = mine.map((t) => `${t.doneBy.includes(member.id) ? '✅' : '⬜'} \`#${t.id}\` **${t.title}**${t.dueAt ? ` · due <t:${Math.floor(Date.parse(t.dueAt) / 1000)}:R>` : ''}`).join('\n')
  return infoEmbed('Your tasks').setDescription(list || 'You have no tasks.')
}

/** Move someone on the ladder by hand. */
async function moveByHand(guild: Guild, actor: GuildMember, target: GuildMember, roleId: string, kind: 'promote' | 'demote') {
  if (!(await staffCheck(actor, 'approvePromotions'))) throw new CommandError('You need the staff permission to approve promotions.')
  const setup = await staffSetup(guild.id)
  const to = setup.roles.find((r) => r.roleId === roleId)
  if (!to) throw new CommandError('That role is not a staff role.')
  if (target.id === actor.id && !managesServer(actor)) throw new CommandError("You can't move yourself.")
  const from = rankRole(setup, target)
  const points = (await scores(guild.id, windowStart(setup.settings))).get(target.id) ?? 0
  await moveRank(guild, target, kind, from?.roleId ?? null, to.roleId, actor.id, points)
  return `${target} is now <@&${to.roleId}>.`
}

const group = (name: string, description: string) => new SlashCommandSubcommandGroupBuilder().setName(name).setDescription(description)

/** The member a text command is about: the one mentioned or replied to, or else whoever wrote it. */
async function memberOrSelf(ctx: PrefixContext): Promise<GuildMember> {
  if (!ctx.args.length && !ctx.replied) return ctx.member
  return (await targetMember(ctx)).member
}

export default defineCommand({
  category: 'Server',
  scope: 'Global',
  help: 'Staff management: your score and progress on the staff ladder, the leaderboard, leave, shifts, reviews and tasks.',
  premium: 'server',
  subcommands: {
    stats: { help: 'Shows the points, rank, progress to the next rank and quota of a staff member.', example: '/staff stats' },
    leaderboard: { help: 'Shows the staff with the most points in the scoring window.' },
    'loa start': { help: 'Go on leave. Your minimum and quota don\'t count until you are back.' },
    'loa end': { help: 'Come back from leave early.' },
    clockin: { help: 'Go on duty for a shift.' },
    clockout: { help: 'Go off duty.' },
    online: { help: 'Lists the staff who are on duty.' },
    review: { help: 'Rate a staff member from 1 to 5 stars.' },
    tasks: { help: 'Lists your tasks.' },
    done: { help: 'Marks one of your tasks as done.' },
    promote: { help: 'Promotes a staff member to a staff role by hand.', staffPermission: 'approvePromotions' },
    demote: { help: 'Demotes a staff member to a staff role by hand.', staffPermission: 'approvePromotions' },
  },
  data: serverSlash('staff', 'Staff management')
    .addSubcommand(subcommand('stats', 'See your staff stats, or those of another staff member').addUserOption(named('member', 'Staff member')))
    .addSubcommand(subcommand('leaderboard', 'The staff with the most points'))
    .addSubcommandGroup(
      group('loa', 'Leave of absence')
        .addSubcommand(subcommand('start', 'Go on leave').addIntegerOption(required('days', 'How many days', { min: 1, max: 365 })).addStringOption(named('reason', 'Why')))
        .addSubcommand(subcommand('end', 'Come back from leave')),
    )
    .addSubcommand(subcommand('clockin', 'Go on duty'))
    .addSubcommand(subcommand('clockout', 'Go off duty'))
    .addSubcommand(subcommand('online', 'Staff on duty'))
    .addSubcommand(
      subcommand('review', 'Rate a staff member')
        .addUserOption(required('member', 'Staff member'))
        .addIntegerOption(required('stars', '1 to 5', { min: 1, max: 5 }))
        .addStringOption(named('comment', 'What was good or bad')),
    )
    .addSubcommand(subcommand('tasks', 'Your tasks'))
    .addSubcommand(subcommand('done', 'Mark a task as done').addIntegerOption(required('task', 'Number of the task', { min: 1 })))
    .addSubcommand(subcommand('promote', 'Promote a staff member').addUserOption(required('member', 'Staff member')).addRoleOption(required('role', 'Their new staff role')))
    .addSubcommand(subcommand('demote', 'Demote a staff member').addUserOption(required('member', 'Staff member')).addRoleOption(required('role', 'Their new staff role'))),

  execute: (interaction) =>
    inServer(interaction, async (ctx, sub) => {
      const guild = ctx.guild
      await needStaff(ctx.member)
      const reply = (content: string) => ctx.editReply({ content, allowedMentions: NO_PINGS })
      const group = ctx.options.getSubcommandGroup(false)
      if (group === 'loa') {
        if (sub === 'start') return reply(await startLoa(guild, ctx.member, ctx.options.getInteger('days', true), ctx.options.getString('reason') ?? ''))
        return reply((await endLoa(guild, ctx.user.id, ctx.user.id)) ? 'Welcome back!' : "You weren't on leave.")
      }
      switch (sub) {
        case 'stats': {
          const target = ctx.options.getMember('member') ?? ctx.member
          return ctx.editReply({ embeds: [await statsEmbed(guild, ctx.member, target)], allowedMentions: NO_PINGS })
        }
        case 'leaderboard': return ctx.editReply({ embeds: [await leaderboard(guild, ctx.member)], allowedMentions: NO_PINGS })
        case 'clockin': return reply(await clockIn(guild, ctx.member))
        case 'clockout': return reply(await clockOut(guild, ctx.user.id))
        case 'online': {
          const ids = await onDuty(guild.id)
          return reply(ids.length ? `On duty: ${ids.map((id) => `<@${id}>`).join(', ')}` : 'Nobody is on duty.')
        }
        case 'review': {
          const target = ctx.options.getMember('member')
          if (!target || !(await staffStatus(target)).staff) throw new CommandError('They are not on the staff.')
          const { settings } = await staffSetup(guild.id)
          const admin = managesServer(ctx.member) || (await staffCheck(ctx.member, 'approvePromotions'))
          if (!admin && !settings.reviews.peers) throw new CommandError('Only admins can review staff here.')
          await review(guild, target.id, ctx.member, admin ? 'admin' : 'peer', ctx.options.getInteger('stars', true), ctx.options.getString('comment') ?? '')
          return reply(`Thank you for reviewing ${target}.`)
        }
        case 'tasks': return ctx.editReply({ embeds: [await tasksEmbed(guild, ctx.member)] })
        case 'done': return reply(await completeTask(guild, ctx.options.getInteger('task', true), ctx.member, ctx.user.id))
        case 'promote':
        case 'demote': {
          const target = ctx.options.getMember('member')
          if (!target) throw new CommandError('That user is not in this server.')
          return reply(await moveByHand(guild, ctx.member, target, ctx.options.getRole('role', true).id, sub))
        }
      }
    }),

  prefix: {
    stats: {
      usage: 'stats [member]',
      subcommand: 'stats',
      run: async (ctx) => {
        await needStaff(ctx.member)
        await ctx.reply({ embeds: [await statsEmbed(ctx.message.guild, ctx.member, await memberOrSelf(ctx))] })
      },
    },
    staffboard: {
      usage: 'staffboard',
      aliases: ['slb'],
      subcommand: 'leaderboard',
      run: async (ctx) => {
        await needStaff(ctx.member)
        await ctx.reply({ embeds: [await leaderboard(ctx.message.guild, ctx.member)] })
      },
    },
    clockin: { usage: 'clockin', aliases: ['ci'], subcommand: 'clockin', run: async (ctx) => { await needStaff(ctx.member); await ctx.reply(await clockIn(ctx.message.guild, ctx.member)) } },
    clockout: { usage: 'clockout', aliases: ['co'], subcommand: 'clockout', run: async (ctx) => { await needStaff(ctx.member); await ctx.reply(await clockOut(ctx.message.guild, ctx.member.id)) } },
    loa: {
      usage: 'loa <days> [reason] | loa end',
      subcommand: 'loa start',
      run: async (ctx) => {
        await needStaff(ctx.member)
        if (ctx.args[0]?.toLowerCase() === 'end') return void (await ctx.reply((await endLoa(ctx.message.guild, ctx.member.id, ctx.member.id)) ? 'Welcome back!' : "You weren't on leave."))
        const days = Number(ctx.args[0])
        if (!Number.isInteger(days)) throw usageError(ctx, { usage: 'loa <days> [reason] | loa end' })
        await ctx.reply(await startLoa(ctx.message.guild, ctx.member, days, ctx.args.slice(1).join(' ')))
      },
    },
  },
})
