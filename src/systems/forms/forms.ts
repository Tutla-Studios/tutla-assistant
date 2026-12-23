/**
 * Forms that members fill in, either in a window in Discord or as a course: question by question in direct
 * messages. What they answer is posted in a channel. Applications can be accepted or rejected, there or on the
 * dashboard.
 */
import {
  ActionRowBuilder, AttachmentBuilder, ButtonBuilder, ButtonStyle, ChannelType, LabelBuilder, ModalBuilder, PermissionFlagsBits, StringSelectMenuBuilder, TextInputBuilder, TextInputStyle,
  type AnySelectMenuInteraction, type ButtonInteraction, type Client, type Guild, type GuildMember, type Message, type MessageActionRowComponentBuilder, type ModalSubmitInteraction,
} from 'discord.js'
import type { FormSubmission } from '@/generated/prisma/client'
import { SettingError } from '@/systems/settings/builder'
import { infoEmbed } from '@/bot/helpers/embeds'
import { CommandError } from '@/bot/helpers/errors'
import { FORM_LIMITS, type FormConfig, type FormQuestion, type SubmissionEntry, type SubmissionStatus } from './types'
import { prisma } from '@/lib/database/prisma'
import { getConfig } from '@/systems/shared/config'
import { giveable, json, knownRoles, line, object, objects, oneOf, postable, saved, strings, whole, type Editor } from '@/systems/shared/input'
import { buildMessage, parseSpec, serverValues, userValues } from '@/systems/shared/messages'
import { putPanel, removePanel } from '@/systems/shared/panels'

export const MAX_FORMS = 25
/** Questions in one window. */
const PER_WINDOW = 5
const DAY = 86_400_000
/** Submissions are deleted this long after they were handled. */
const KEEP_DAYS = 30

type Answer = { question: string; answer: string }
type Row = ActionRowBuilder<MessageActionRowComponentBuilder>

const row = (...components: MessageActionRowComponentBuilder[]): Row => new ActionRowBuilder<MessageActionRowComponentBuilder>().addComponents(components)
const button = (id: string, label: string, style = ButtonStyle.Secondary) => new ButtonBuilder().setCustomId(`form:${id}`).setLabel(label).setStyle(style)
const cut = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1)}…` : text)

// ── setting up ───────────────────────────────────────────────────────────────

export async function saveForm(guild: Guild, id: unknown, raw: unknown, editor: Editor): Promise<void> {
  const input = object(raw)
  const { forms } = await getConfig(guild.id)
  const now = forms.find((f) => f.id === id)
  if (id !== null && !now) throw new SettingError('That form no longer exists.')
  if (!now && forms.length >= MAX_FORMS) throw new SettingError(`A server can have at most ${MAX_FORMS} forms.`)

  const style = oneOf(input.style, ['modal', 'course'], 'Choose a window or a course.')
  const questions = objects(input.questions, FORM_LIMITS.questions, 'questions').map((q, i): FormQuestion => {
    const n = `question ${i + 1}`
    const type = oneOf(q.type, ['short', 'long', 'choice'], `Choose what kind of answer ${n} takes.`)
    const choices = type === 'choice' ? strings(q.choices, FORM_LIMITS.choices).map((c) => line(c, 0, FORM_LIMITS.choice, `A choice of ${n}`)).filter(Boolean) : []
    if (type === 'choice' && new Set(choices).size < 2) throw new SettingError(`Give ${n} at least two choices.`)
    return { label: line(q.label, 1, style === 'modal' ? 100 : FORM_LIMITS.label, style === 'modal' ? `In a window, ${n}` : n[0].toUpperCase() + n.slice(1)), type, required: q.required !== false, choices: [...new Set(choices)] }
  })
  if (!questions.length) throw new SettingError('Add at least one question.')

  const application = input.application === true
  const next = {
    name: line(input.name, 1, 60, 'The name'),
    enabled: input.enabled !== false,
    style,
    questions,
    submissionChannelId: input.submissionChannelId === now?.submissionChannelId && now ? now.submissionChannelId : postable(guild, input.submissionChannelId, 'channel for submissions').id,
    application,
    // Staff applications are for roles that can moderate, so someone who manages the server may choose those.
    roleIds: application ? giveable(guild, input.roleIds, now?.roleIds ?? [], { powerful: editor.admin }) : [],
    reviewerRoleIds: application ? knownRoles(guild, input.reviewerRoleIds) : [],
    pingReviewers: application && input.pingReviewers === true,
    requiredRoleIds: knownRoles(guild, input.requiredRoleIds),
    cooldownDays: whole(input.cooldownDays ?? 0, 0, KEEP_DAYS, 'The number of days'),
    acceptMessage: parseSpec(input.acceptMessage, 'formResult'),
    rejectMessage: parseSpec(input.rejectMessage, 'formResult'),
    channelId: String(input.channelId ?? ''),
    message: parseSpec(input.message, 'panel'),
    button: line(input.button, 1, 80, 'The text of the button'),
  }
  const data = {
    ...next, questions: json(next.questions), roleIds: json(next.roleIds), reviewerRoleIds: json(next.reviewerRoleIds), requiredRoleIds: json(next.requiredRoleIds),
    acceptMessage: json(next.acceptMessage), rejectMessage: json(next.rejectMessage), message: json(next.message),
  }
  const form = now ?? (await prisma.form.create({ data: { guildId: guild.id, ...data } }))
  try {
    const open = row(button(`apply:${form.id}`, next.enabled ? next.button : cut(`${next.button} (closed)`, 80), ButtonStyle.Primary).setDisabled(!next.enabled))
    const message = await putPanel(guild, now, next.channelId, next.message, [open])
    await saved(guild, prisma.form.update({ where: { id: form.id }, data: { ...data, messageId: message.id } }))
  } catch (err) {
    if (!now) await prisma.form.delete({ where: { id: form.id } })
    throw err
  }
}

/** Also deletes everything people filled in. */
export async function deleteForm(guild: Guild, id: unknown): Promise<void> {
  const now = (await getConfig(guild.id)).forms.find((f) => f.id === id)
  if (!now) throw new SettingError('That form no longer exists.')
  await saved(guild, prisma.form.deleteMany({ where: { id: now.id, guildId: guild.id } }))
  await removePanel(guild, now)
}

// ── filling one in ───────────────────────────────────────────────────────────

interface Applicant {
  guild: Guild
  member: GuildMember
  form: FormConfig
}

/** The form and the member, also from a direct message. */
async function applicant(client: Client, userId: string, formId: number): Promise<Applicant> {
  const found = Number.isInteger(formId) ? await prisma.form.findUnique({ where: { id: formId }, select: { guildId: true } }) : null
  const guild = found ? client.guilds.cache.get(found.guildId) : undefined
  const form = guild && (await getConfig(guild.id)).forms.find((f) => f.id === formId)
  if (!guild || !form?.enabled) throw new CommandError('This form is closed.')
  const member = await guild.members.fetch(userId).catch(() => null)
  if (!member) throw new CommandError(`You have to be in ${guild.name} to fill in this form.`)
  return { guild, member, form }
}

/** Throws when the member can't fill in the form now. */
async function mayApply({ form, member }: Applicant): Promise<void> {
  if (form.requiredRoleIds.length && !form.requiredRoleIds.some((id) => member.roles.cache.has(id))) {
    throw new CommandError(`You need ${form.requiredRoleIds.length > 1 ? 'one of these roles' : 'this role'} to fill in this form: ${form.requiredRoleIds.map((id) => member.guild.roles.cache.get(id)?.name ?? 'a deleted role').join(', ')}`)
  }
  const last = await prisma.formSubmission.findFirst({ where: { formId: form.id, userId: member.id }, orderBy: { createdAt: 'desc' } })
  if (last?.status === 'open' && form.application) throw new CommandError("You've already applied. You get a message here as soon as somebody has looked at it.")
  const again = last ? last.createdAt.getTime() + form.cooldownDays * DAY : 0
  if (again > Date.now()) throw new CommandError(`You can fill in this form again <t:${Math.ceil(again / 1000)}:R>.`)
}

const key = (userId: string, formId: number) => ({ userId_formId: { userId, formId } })

// In a window. Forms with more than five questions take more than one, with a button in between.

const windows = (form: FormConfig) => Math.ceil(form.questions.length / PER_WINDOW)

function formWindow(form: FormConfig, page: number): ModalBuilder {
  const start = page * PER_WINDOW
  const modal = new ModalBuilder().setCustomId(`form:window:${form.id}:${page}`).setTitle(cut(windows(form) > 1 ? `${cut(form.name, 35)} (${page + 1}/${windows(form)})` : form.name, 45))
  return modal.addLabelComponents(form.questions.slice(start, start + PER_WINDOW).map((q, i) => {
    const id = `q${start + i}`
    // Labels are short, so longer questions go in the text under them.
    const label = new LabelBuilder().setLabel(q.label.length > 45 ? `Question ${start + i + 1}` : q.label)
    if (q.label.length > 45) label.setDescription(q.label)
    if (q.type === 'choice') {
      const menu = new StringSelectMenuBuilder().setCustomId(id).setRequired(q.required).setMinValues(q.required ? 1 : 0).setMaxValues(1).setPlaceholder('Choose one').addOptions(q.choices.map((c, n) => ({ label: c, value: String(n) })))
      return label.setStringSelectMenuComponent(menu)
    }
    return label.setTextInputComponent(
      new TextInputBuilder().setCustomId(id).setStyle(q.type === 'long' ? TextInputStyle.Paragraph : TextInputStyle.Short).setRequired(q.required).setMaxLength(q.type === 'long' ? FORM_LIMITS.long : FORM_LIMITS.short),
    )
  }))
}

async function onWindow(i: ModalSubmitInteraction, formId: number, page: number) {
  await i.deferReply({ ephemeral: true })
  const who = await applicant(i.client, i.user.id, formId)
  const { form } = who
  await mayApply(who)
  const session = page ? await prisma.formSession.findUnique({ where: key(i.user.id, formId) }) : null
  if (page && (!session || session.course || session.step !== page)) throw new CommandError('This form was started again somewhere else. Press the button of the form to start over.')
  const answers = [...((session?.answers ?? []) as Answer[])]
  const start = page * PER_WINDOW
  form.questions.slice(start, start + PER_WINDOW).forEach((q, n) => {
    const id = `q${start + n}`
    // The form can have been changed while the window was open.
    if (!i.fields.fields.has(id)) throw new CommandError('This form was just changed. Press the button of the form to start over.')
    const choice = q.type === 'choice' ? i.fields.getStringSelectValues(id)[0] : undefined
    answers.push({ question: q.label, answer: (q.type === 'choice' ? (choice === undefined ? '' : q.choices[Number(choice)]) : i.fields.getTextInputValue(id).trim()) ?? '' })
  })
  if (page + 1 < windows(form)) {
    const data = { course: false, step: page + 1, answers: json(answers) }
    await prisma.formSession.upsert({ where: key(i.user.id, formId), update: data, create: { userId: i.user.id, formId, ...data } })
    await i.editReply({ content: `Part ${page + 1} of ${windows(form)} is done.`, components: [row(button(`next:${formId}:${page + 1}`, 'Continue', ButtonStyle.Primary))] })
    return
  }
  await prisma.formSession.deleteMany({ where: { userId: i.user.id, formId } })
  await submit(who, answers)
  await i.editReply({ content: thanks(form), components: [] })
}

const thanks = (form: FormConfig) => (form.application ? `Your application for **${form.name}** was sent. You get a message here when it is accepted or rejected.` : `Your answers for **${form.name}** were sent. Thank you!`)

// As a course. `step` is the question they are at: -1 before they press start, and past the last one while they look it over.

const courseOf = (userId: string) => prisma.formSession.findFirst({ where: { userId, course: true }, orderBy: { updatedAt: 'desc' }, include: { form: { select: { name: true } } } })

async function startCourse(i: ButtonInteraction, { guild, form }: Applicant) {
  const other = await courseOf(i.user.id)
  if (other && other.formId !== form.id) {
    await i.editReply({ content: `You're still filling in **${other.form.name}** in your direct messages. Finish that first, or cancel it.`, components: [row(button(`cancel:${other.formId}`, 'Cancel it', ButtonStyle.Danger))] })
    return
  }
  const count = form.questions.length
  const intro = infoEmbed(form.name).setDescription(
    `This is from **${guild.name}**. I'll ask you ${count} question${count === 1 ? '' : 's'}, one at a time. Answer with a message, and take as long as you need.\n\nNothing is sent until you have looked it over.`,
  )
  const sent = await i.user.send({ embeds: [intro], components: [row(button(`start:${form.id}`, 'Start', ButtonStyle.Success), button(`cancel:${form.id}`, 'Cancel', ButtonStyle.Danger))] }).catch(() => null)
  if (!sent) throw new CommandError("I can't send you a direct message. Allow direct messages from this server in its privacy settings, then try again.")
  const data = { course: true, step: -1, answers: json([]) }
  await prisma.formSession.upsert({ where: key(i.user.id, form.id), update: data, create: { userId: i.user.id, formId: form.id, ...data } })
  await i.editReply({ content: `Continue in your direct messages: ${sent.url}` })
}

/** The message for a step of the course. */
function courseStep(form: FormConfig, step: number, answers: Answer[]) {
  const q = form.questions[step]
  if (!q) {
    const text = answers.map((a, n) => `**${n + 1}. ${cut(a.question, 100)}**\n${cut(a.answer, 250) || '*No answer*'}`).join('\n\n')
    return {
      embeds: [infoEmbed('Ready to send?').setDescription(cut(text, 4000)).setFooter({ text: form.name })],
      components: [row(button(`submit:${form.id}`, 'Send', ButtonStyle.Success), button(`start:${form.id}`, 'Start over'), button(`cancel:${form.id}`, 'Cancel', ButtonStyle.Danger))],
    }
  }
  const hint = q.type === 'choice' ? 'Choose one below.' : `Answer with a message of up to ${(q.type === 'long' ? FORM_LIMITS.long : FORM_LIMITS.short).toLocaleString('en')} characters.`
  const components: Row[] = []
  if (q.type === 'choice') components.push(row(new StringSelectMenuBuilder().setCustomId(`form:choice:${form.id}:${step}`).setPlaceholder('Choose one').addOptions(q.choices.map((c, n) => ({ label: c, value: String(n) })))))
  components.push(row(...(q.required ? [] : [button(`skip:${form.id}:${step}`, 'Skip')]), button(`cancel:${form.id}`, 'Cancel', ButtonStyle.Danger)))
  return { embeds: [infoEmbed(q.label).setDescription(hint).setFooter({ text: `${form.name} · question ${step + 1} of ${form.questions.length}` })], components }
}

/** Save an answer, and give the next step. Null when that question was already answered. */
async function answer(userId: string, form: FormConfig, step: number, text: string) {
  const session = await prisma.formSession.findUnique({ where: key(userId, form.id) })
  const q = form.questions[step]
  if (!session?.course || session.step !== step || !q) return null
  const answers = [...(session.answers as Answer[]), { question: q.label, answer: text }]
  const { count } = await prisma.formSession.updateMany({ where: { userId, formId: form.id, step }, data: { step: step + 1, answers: json(answers) } })
  return count ? courseStep(form, step + 1, answers) : null
}

/** A direct message may be the answer to a question. */
export async function onDirectMessage(message: Message): Promise<void> {
  const session = await courseOf(message.author.id)
  if (!session || session.step < 0) return
  const say = async (content: string) => void (await message.reply({ content, allowedMentions: { repliedUser: false } }))
  let form: FormConfig
  try {
    form = (await applicant(message.client, message.author.id, session.formId)).form
  } catch (err) {
    await prisma.formSession.deleteMany({ where: { userId: message.author.id, formId: session.formId } })
    if (err instanceof CommandError) return say(err.message)
    throw err
  }
  const q = form.questions[session.step]
  if (!q) return
  let text = [message.content.trim(), ...message.attachments.map((a) => a.url)].filter(Boolean).join('\n')
  if (!text) return say('Please answer with text.')
  if (q.type === 'choice') {
    const choice = q.choices.find((c) => c.toLowerCase() === text.toLowerCase())
    if (!choice) return say('Please choose one from the menu above.')
    text = choice
  }
  const max = q.type === 'long' ? FORM_LIMITS.long : FORM_LIMITS.short
  if (text.length > max) return say(`That's ${text.length.toLocaleString('en')} characters, and at most ${max.toLocaleString('en')} fit. Please make it shorter.`)
  const next = await answer(message.author.id, form, session.step, text)
  if (next && message.channel.isSendable()) await message.channel.send(next)
}

async function onCourseComponent(i: ButtonInteraction | AnySelectMenuInteraction, action: string, formId: number, step: number) {
  await i.deferUpdate()
  const where = { userId: i.user.id, formId }
  if (action === 'cancel') {
    const { count } = await prisma.formSession.deleteMany({ where })
    await i.editReply({ content: count ? 'Cancelled. Nothing was sent.' : 'This was already sent or cancelled.', embeds: [], components: [] })
    return
  }
  const gone = () => i.editReply({ content: 'This was already sent or cancelled. Press the button of the form in the server to start again.', embeds: [], components: [] })
  const who = await applicant(i.client, i.user.id, formId)
  const { form } = who
  if (action === 'start') {
    const { count } = await prisma.formSession.updateMany({ where: { ...where, course: true }, data: { step: 0, answers: json([]) } })
    if (!count) return void (await gone())
    await i.editReply({ components: [] })
    await i.followUp(courseStep(form, 0, []))
    return
  }
  if (action === 'submit') {
    const session = await prisma.formSession.findUnique({ where: { userId_formId: where } })
    if (!session?.course || session.step < form.questions.length) return void (await gone())
    await mayApply(who)
    // Pressing it twice sends it once.
    if (!(await prisma.formSession.deleteMany({ where })).count) return
    await submit(who, session.answers as Answer[])
    await i.editReply({ components: [] })
    await i.followUp(thanks(form))
    return
  }
  const q = form.questions[step]
  const text = action === 'skip' ? (q?.required === false ? '' : null) : i.isAnySelectMenu() ? (q?.choices[Number(i.values[0])] ?? null) : null
  const next = text === null ? null : await answer(i.user.id, form, step, text)
  await i.editReply({ components: [] })
  if (!next) throw new CommandError('That question was already answered, or the form was changed.')
  if (text) await i.followUp({ content: `You chose: ${text}`, allowedMentions: { parse: [] } })
  await i.followUp(next)
}

// ── submissions ──────────────────────────────────────────────────────────────

const LOOK: Record<SubmissionStatus, { color: number; label: string }> = {
  open: { color: 0xcdb17f, label: 'Waiting for an answer' },
  accepted: { color: 0x3fa45b, label: 'Accepted' },
  rejected: { color: 0xc94f4f, label: 'Rejected' },
  done: { color: 0xcdb17f, label: '' },
}

function submissionMessage(s: FormSubmission, formName: string) {
  const answers = s.answers as Answer[]
  const status = s.status as SubmissionStatus
  const text = answers.map((a) => `**${a.question}**\n${a.answer || '*No answer*'}`).join('\n\n')
  const embed = infoEmbed(formName)
    .setColor(LOOK[status].color)
    .setAuthor({ name: s.username, iconURL: s.avatarUrl ?? undefined })
    .setDescription(cut(text, 4000))
    .addFields({ name: 'From', value: `<@${s.userId}>`, inline: true })
    .setFooter({ text: `Submission ${s.id}` })
    .setTimestamp(s.createdAt)
  if (status !== 'done') embed.addFields({ name: 'Status', value: LOOK[status].label + (s.reviewerName ? ` by ${s.reviewerName}` : ''), inline: true })
  if (s.reason) embed.addFields({ name: 'Reason', value: cut(s.reason, 1024) })
  const components = status === 'open'
    ? [row(button(`accept:${s.id}`, 'Accept', ButtonStyle.Success), button(`reject:${s.id}`, 'Reject', ButtonStyle.Danger), button(`why:accept:${s.id}`, 'Accept with reason'), button(`why:reject:${s.id}`, 'Reject with reason'))]
    : []
  const full = answers.map((a, n) => `${n + 1}. ${a.question}\n${a.answer || '(no answer)'}`).join('\n\n')
  return { embeds: [embed], components, files: text.length > 4000 ? [new AttachmentBuilder(Buffer.from(full), { name: 'answers.txt' })] : [] }
}

async function submit({ guild, member, form }: Applicant, answers: Answer[]): Promise<void> {
  const s = await prisma.formSubmission.create({
    data: {
      formId: form.id, guildId: guild.id, userId: member.id, username: member.user.username, avatarUrl: member.displayAvatarURL({ size: 128 }), answers: json(answers),
      status: form.application ? 'open' : 'done', handledAt: form.application ? null : new Date(),
    },
  })
  const channel = guild.channels.cache.get(form.submissionChannelId)
  const ping = form.pingReviewers ? form.reviewerRoleIds.filter((id) => guild.roles.cache.has(id)) : []
  try {
    if (!channel?.isTextBased()) throw new Error('its channel is gone')
    const message = await channel.send({ ...submissionMessage(s, form.name), content: ping.map((id) => `<@&${id}>`).join(' ') || undefined, allowedMentions: { roles: ping } })
    await prisma.formSubmission.update({ where: { id: s.id }, data: { channelId: channel.id, messageId: message.id } })
  } catch (err) {
    // It is still on the dashboard.
    console.warn(`Can't post a submission of form ${form.id} in ${guild.name}:`, (err as Error).message)
  }
}

export interface Reviewer {
  /** Their Discord account, if they have one connected. */
  id: string | null
  name: string
}

/** Accept or reject an application. Returns what didn't work, for the reviewer. */
export async function decide(guild: Guild, id: unknown, accept: boolean, rawReason: unknown, reviewer: Reviewer): Promise<string[]> {
  const s = typeof id === 'number' && Number.isInteger(id) ? await prisma.formSubmission.findFirst({ where: { id, guildId: guild.id } }) : null
  if (!s) throw new SettingError('That application no longer exists.')
  if (reviewer.id === s.userId) throw new SettingError("You can't decide about your own application.")
  const reason = typeof rawReason === 'string' ? rawReason.trim().slice(0, 1000) : ''
  const { count } = await prisma.formSubmission.updateMany({
    where: { id: s.id, status: 'open' },
    data: { status: accept ? 'accepted' : 'rejected', reason: reason || null, reviewerName: reviewer.name, handledAt: new Date() },
  })
  if (!count) throw new SettingError('Somebody has already decided about this application.')

  const form = (await getConfig(guild.id)).forms.find((f) => f.id === s.formId)
  const member = await guild.members.fetch(s.userId).catch(() => null)
  const problems: string[] = []
  if (!member) problems.push('They are no longer in the server.')
  const roles = accept ? (form?.roleIds ?? []).filter((r) => guild.roles.cache.has(r)) : []
  if (member && roles.length) await member.roles.add(roles, `Application accepted by ${reviewer.name}`).catch(() => problems.push("I couldn't give them their role. Put my role above it."))
  if (member && form) {
    const values = { ...serverValues(guild), ...userValues(member.user, member), 'form.name': form.name, reason, reviewer: reviewer.name }
    await member.send(buildMessage(accept ? form.acceptMessage : form.rejectMessage, values)).catch(() => problems.push("They don't accept direct messages, so they weren't told."))
  }
  const channel = s.channelId ? guild.channels.cache.get(s.channelId) : undefined
  const after = await prisma.formSubmission.findUnique({ where: { id: s.id } })
  if (after && s.messageId && channel?.isTextBased()) {
    const { embeds, components } = submissionMessage(after, form?.name ?? 'Form')
    await channel.messages.edit(s.messageId, { embeds, components }).catch(() => null)
  }
  return problems
}

export async function listSubmissions(guild: Guild): Promise<SubmissionEntry[]> {
  const include = { form: { select: { name: true } } }
  const [open, rest] = await Promise.all([
    prisma.formSubmission.findMany({ where: { guildId: guild.id, status: 'open' }, orderBy: { createdAt: 'asc' }, take: 200, include }),
    prisma.formSubmission.findMany({ where: { guildId: guild.id, status: { not: 'open' } }, orderBy: { createdAt: 'desc' }, take: 200, include }),
  ])
  return [...open, ...rest].map((s) => ({
    id: s.id, formId: s.formId, form: s.form.name, userId: s.userId, username: s.username, avatarUrl: s.avatarUrl, answers: s.answers as Answer[],
    status: s.status as SubmissionStatus, reason: s.reason, reviewerName: s.reviewerName, createdAt: s.createdAt.toISOString(),
    url: s.channelId && s.messageId ? `https://discord.com/channels/${guild.id}/${s.channelId}/${s.messageId}` : null,
  }))
}

/** Forget submissions from over a month ago, and forms people stopped filling in. */
export async function cleanForms(): Promise<void> {
  await prisma.formSubmission.deleteMany({ where: { handledAt: { lt: new Date(Date.now() - KEEP_DAYS * DAY) } } })
  await prisma.formSession.deleteMany({ where: { updatedAt: { lt: new Date(Date.now() - DAY) } } })
}

// ── buttons, menus and windows ───────────────────────────────────────────────

async function review(i: ButtonInteraction | ModalSubmitInteraction, action: string, accept: boolean, id: number) {
  if (!i.inCachedGuild()) return
  const s = await prisma.formSubmission.findFirst({ where: { id, guildId: i.guildId } })
  if (!s) throw new CommandError('That application no longer exists.')
  const form = (await getConfig(i.guildId)).forms.find((f) => f.id === s.formId)
  if (!i.member.permissions.has(PermissionFlagsBits.ManageGuild) && !form?.reviewerRoleIds.some((r) => i.member.roles.cache.has(r))) throw new CommandError("You can't accept or reject these applications.")
  if (action === 'why' && i.isButton()) {
    const input = new TextInputBuilder().setCustomId('reason').setStyle(TextInputStyle.Paragraph).setMaxLength(1000)
    await i.showModal(new ModalBuilder().setCustomId(`form:because:${accept ? 'accept' : 'reject'}:${id}`).setTitle(accept ? 'Accept with reason' : 'Reject with reason').addLabelComponents(new LabelBuilder().setLabel('Reason').setDescription('They can see this.').setTextInputComponent(input)))
    return
  }
  await i.deferReply({ ephemeral: true })
  const problems = await decide(i.guild, id, accept, i.isModalSubmit() ? i.fields.getTextInputValue('reason') : '', { id: i.user.id, name: i.member.displayName })
  await i.editReply([accept ? 'Accepted.' : 'Rejected.', ...problems].join(' '))
}

export async function onFormComponent(i: ButtonInteraction | AnySelectMenuInteraction | ModalSubmitInteraction): Promise<void> {
  const [, action, a, b] = i.customId.split(':')
  switch (action) {
    case 'apply': {
      if (!i.isButton()) return
      const who = await applicant(i.client, i.user.id, Number(a))
      await mayApply(who)
      if (who.form.style === 'modal') return i.showModal(formWindow(who.form, 0))
      await i.deferReply({ ephemeral: true })
      return startCourse(i, who)
    }
    case 'next': {
      if (!i.isButton()) return
      const { form } = await applicant(i.client, i.user.id, Number(a))
      if (form.style !== 'modal' || Number(b) >= windows(form)) throw new CommandError('This form was just changed. Press the button of the form to start over.')
      return i.showModal(formWindow(form, Number(b)))
    }
    case 'window':
      return i.isModalSubmit() ? onWindow(i, Number(a), Number(b)) : undefined
    case 'start':
    case 'cancel':
    case 'skip':
    case 'choice':
    case 'submit':
      return i.isModalSubmit() ? undefined : onCourseComponent(i, action, Number(a), Number(b))
    case 'accept':
    case 'reject':
      return i.isButton() ? review(i, action, action === 'accept', Number(a)) : undefined
    case 'why':
    case 'because':
      return i.isAnySelectMenu() ? undefined : review(i, action, a === 'accept', Number(b))
  }
}

export const isDirectMessage = (message: Message) => message.channel.type === ChannelType.DM
