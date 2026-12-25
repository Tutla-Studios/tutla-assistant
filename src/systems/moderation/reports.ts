/** Reports: members tell staff about someone, and staff accept, act on or ignore them. */
import { ButtonStyle, type Guild, type GuildMember, type Message, type User } from 'discord.js'
import { prisma } from '@/lib/database/prisma'
import { CommandError } from '@/bot/helpers/errors'
import { field, infoEmbed } from '@/bot/helpers/embeds'
import { button, NO_PINGS, row } from '@/bot/helpers/replies'
import { forgetModSetup, hasCases, modSetup, punish } from './cases'
import type { ReportView } from './types'

type ReportRow = Awaited<ReturnType<typeof prisma.modReport.findFirstOrThrow>>

export const reportView = (r: ReportRow): ReportView => ({
  id: r.id, reporterId: r.reporterId, reporterName: r.reporterName, userId: r.userId, userName: r.userName, reason: r.reason, content: r.content,
  messageUrl: r.messageUrl, status: r.status as ReportView['status'], handledBy: r.handledBy, createdAt: r.createdAt.toISOString(),
})

const STATUS = { open: 'Open', accepted: 'Accepted', ignored: 'Ignored' }

function reportEmbed(r: ReportRow) {
  const embed = infoEmbed(`Report ${r.id}`)
    .setColor(r.status === 'open' ? 0xd9a441 : r.status === 'accepted' ? 0x4caf7d : 0x888888)
    .addFields(field('Member', `<@${r.userId}> (${r.userName})`), field('By', r.reporterId ? `<@${r.reporterId}>` : r.reporterName), field('Reason', r.reason || 'None given', false))
  if (r.content) embed.addFields(field('Message', `> ${r.content.slice(0, 900).replace(/\n/g, '\n> ')}`, false))
  if (r.messageUrl) embed.addFields(field('Link', r.messageUrl, false))
  if (r.status !== 'open') embed.addFields(field('Status', `${STATUS[r.status as keyof typeof STATUS]}${r.handledBy ? ` by <@${r.handledBy}>` : ''}`))
  return embed.setFooter({ text: `User: ${r.userId}` }).setTimestamp(r.createdAt)
}

const buttons = (id: number) => [
  row(
    button(`mod:report:${id}:warn`, 'Warn', ButtonStyle.Primary),
    button(`mod:report:${id}:mute`, 'Mute'),
    button(`mod:report:${id}:ban`, 'Ban', ButtonStyle.Danger),
    button(`mod:report:${id}:accept`, 'Accept', ButtonStyle.Success),
    button(`mod:report:${id}:ignore`, 'Ignore'),
  ),
]

export interface NewReport {
  /** Null for automod. */
  reporter: GuildMember | null
  user: User
  reason: string
  content?: string
  messageUrl?: string | null
}

/** Keep a report and post it for staff. */
/** Reports need server premium, like cases. */
export const hasReports = (guild: Guild) => hasCases(guild)

export async function postReport(guild: Guild, n: NewReport): Promise<ReportRow> {
  if (!(await hasReports(guild))) throw new CommandError('🔮 Reports need Tutla Premium for this server.')
  const { settings } = await modSetup(guild.id)
  const channel = settings.reports.channelId ? guild.channels.cache.get(settings.reports.channelId) : undefined
  if (!channel?.isTextBased()) throw new CommandError('Reports are off here.')
  const r = await prisma.modReport.create({
    data: {
      guildId: guild.id, reporterId: n.reporter?.id ?? '', reporterName: n.reporter?.user.username ?? 'Automod', userId: n.user.id, userName: n.user.username,
      reason: n.reason.slice(0, 1000), content: (n.content ?? '').slice(0, 1500), messageUrl: n.messageUrl ?? null,
    },
  })
  const ping = settings.reports.pingRoleId
  const posted = await channel.send({ content: ping ? `<@&${ping}>` : undefined, embeds: [reportEmbed(r)], components: buttons(r.id), allowedMentions: ping ? { roles: [ping] } : NO_PINGS }).catch(() => null)
  return posted ? prisma.modReport.update({ where: { id: r.id }, data: { channelId: channel.id, messageId: posted.id } }) : r
}

/** A member reports someone, maybe about one of their messages. Checks that they may. */
export async function makeReport(guild: Guild, reporter: GuildMember, user: User, reason: string, message?: Message | null): Promise<string> {
  const { settings } = await modSetup(guild.id)
  const r = settings.reports
  if (!settings.enabled || !r.enabled || !r.channelId) throw new CommandError('Reports are off in this server.')
  if (!(await hasReports(guild))) throw new CommandError('🔮 Reports need Tutla Premium for this server.')
  if (r.blocked.includes(reporter.id)) throw new CommandError("You can't make reports here.")
  if (user.id === reporter.id) throw new CommandError("You can't report yourself.")
  if (user.id === guild.client.user.id) throw new CommandError("You can't report me.")
  if (r.cooldownSeconds) {
    const last = await prisma.modReport.findFirst({ where: { guildId: guild.id, reporterId: reporter.id }, orderBy: { createdAt: 'desc' }, select: { createdAt: true } })
    const next = last ? last.createdAt.getTime() + r.cooldownSeconds * 1000 : 0
    if (next > Date.now()) throw new CommandError(`You can report again <t:${Math.ceil(next / 1000)}:R>.`)
  }
  await postReport(guild, { reporter, user, reason, content: message?.content, messageUrl: message?.url })
  return 'Thank you. Your report was sent to the staff.'
}

/** Staff handle a report: punish, accept or ignore it. */
export async function answerReport(guild: Guild, id: number, action: 'warn' | 'mute' | 'ban' | 'accept' | 'ignore', actor: GuildMember): Promise<string> {
  const r = await prisma.modReport.findFirst({ where: { id, guildId: guild.id } })
  if (!r) return 'That report is gone.'
  if (r.status !== 'open') return 'Somebody has already handled this.'
  if (!(await hasReports(guild))) return '🔮 Reports need Tutla Premium for this server.'
  if (action === 'warn' || action === 'mute' || action === 'ban') {
    const user = await guild.client.users.fetch(r.userId)
    await punish(guild, { type: action, user, moderator: actor, reason: r.reason || `Report ${r.id}`, evidence: { content: r.content || undefined, messageUrl: r.messageUrl ?? undefined } })
  }
  const { count } = await prisma.modReport.updateMany({ where: { id, status: 'open' }, data: { status: action === 'ignore' ? 'ignored' : 'accepted', handledBy: actor.id, handledAt: new Date() } })
  if (!count) return 'Somebody has already handled this.'
  const done = await prisma.modReport.findUniqueOrThrow({ where: { id } })
  if (done.channelId && done.messageId) {
    const channel = guild.channels.cache.get(done.channelId)
    if (channel?.isTextBased()) await channel.messages.edit(done.messageId, { embeds: [reportEmbed(done)], components: [] }).catch(() => null)
  }
  const { settings } = await modSetup(guild.id)
  if (settings.reports.dmReporter && r.reporterId && action !== 'ignore') {
    const reporter = await guild.client.users.fetch(r.reporterId).catch(() => null)
    await reporter?.send(`Your report of **${r.userName}** in **${guild.name}** was handled by the staff. Thank you!`).catch(() => null)
  }
  return action === 'ignore' ? 'Ignored.' : action === 'accept' ? 'Accepted.' : `Done: ${r.userName} got a ${action === 'ban' ? 'ban' : action === 'mute' ? 'mute' : 'warning'}.`
}

export async function listReports(guildId: string, status: string, page = 0): Promise<{ reports: ReportView[]; total: number }> {
  const where = { guildId, ...(status ? { status } : {}) }
  const [rows, total] = await Promise.all([
    prisma.modReport.findMany({ where, orderBy: { id: 'desc' }, skip: page * 25, take: 25 }),
    prisma.modReport.count({ where }),
  ])
  return { reports: rows.map(reportView), total }
}

/** Members who may not report anymore, or again. */
export async function setReportBlock(guildId: string, userId: string, blocked: boolean): Promise<void> {
  const config = await prisma.modConfig.findUnique({ where: { guildId } })
  const settings = (config?.settings ?? {}) as { reports?: { blocked?: string[] } }
  const list = new Set(settings.reports?.blocked ?? [])
  if (blocked) list.add(userId)
  else list.delete(userId)
  const next = { ...settings, reports: { ...settings.reports, blocked: [...list] } }
  await prisma.modConfig.upsert({ where: { guildId }, update: { settings: next }, create: { guildId, settings: next } })
  forgetModSetup(guildId)
}
