/** Checking custom messages, and turning them into what Discord takes. */
import { EmbedBuilder, type Channel, type Guild, type GuildMember, type Message, type MessageMentionOptions, type PartialGuildMember, type User } from 'discord.js'
import { SettingError } from '@/systems/settings/builder'
import { emptyEmbed, isEmpty, LIMITS, specTexts, type EmbedSpec, type MessageSpec } from '@/lib/messages/message-spec'
import { render, templateError, type TemplateContext, type Values } from '@/lib/messages/template'

// ── checking ─────────────────────────────────────────────────────────────────

const text = (raw: unknown, max: number, name: string): string => {
  if (raw === undefined || raw === null) return ''
  if (typeof raw !== 'string') throw new SettingError(`${name} has to be text.`)
  if (raw.length > max) throw new SettingError(`${name} can be at most ${max.toLocaleString('en')} characters.`)
  return raw.trim()
}

/** A web address, or something with a variable that becomes one. */
const link = (raw: unknown, name: string): string => {
  const url = text(raw, LIMITS.url, name)
  if (url && !url.includes('${') && !validUrl(url)) throw new SettingError(`${name} has to be a link that starts with https://.`)
  return url
}

const validUrl = (url: string) => /^https?:$/.test(URL.parse(url)?.protocol ?? '') && url.length <= LIMITS.url

function parseEmbed(raw: Record<string, unknown>): EmbedSpec {
  const fields = Array.isArray(raw.fields) ? raw.fields : []
  if (fields.length > LIMITS.fields) throw new SettingError(`An embed can have at most ${LIMITS.fields} fields.`)
  const color = text(raw.color, 7, 'The colour')
  if (color && !/^#[0-9a-f]{6}$/i.test(color)) throw new SettingError('The colour has to be a hex code like #ff8800.')
  const embed: EmbedSpec = {
    ...emptyEmbed(),
    title: text(raw.title, LIMITS.title, 'The title'),
    url: link(raw.url, 'The title link'),
    description: text(raw.description, LIMITS.description, 'The description'),
    color,
    authorName: text(raw.authorName, LIMITS.authorName, 'The author'),
    authorIcon: link(raw.authorIcon, "The author's icon"),
    authorUrl: link(raw.authorUrl, "The author's link"),
    footer: text(raw.footer, LIMITS.footer, 'The footer'),
    footerIcon: link(raw.footerIcon, "The footer's icon"),
    image: link(raw.image, 'The image'),
    thumbnail: link(raw.thumbnail, 'The thumbnail'),
    timestamp: raw.timestamp === true,
    fields: fields.map((f: Record<string, unknown>, i) => {
      const field = { name: text(f?.name, LIMITS.fieldName, `The name of field ${i + 1}`), value: text(f?.value, LIMITS.fieldValue, `The text of field ${i + 1}`), inline: f?.inline === true }
      if (!field.name || !field.value) throw new SettingError(`Field ${i + 1} needs a name and a text.`)
      return field
    }),
  }
  const total = [embed.title, embed.description, embed.authorName, embed.footer, ...embed.fields.flatMap((f) => [f.name, f.value])].join('').length
  if (total > LIMITS.total) throw new SettingError(`The text in an embed can be at most ${LIMITS.total} characters together. This one has ${total}.`)
  return embed
}

/** Check a message from the dashboard or a command. Throws SettingError when it can't be used. */
export function parseSpec(raw: unknown, context: TemplateContext): MessageSpec {
  if (!raw || typeof raw !== 'object') throw new SettingError('Write a message.')
  const { content, embed } = raw as Record<string, unknown>
  const spec: MessageSpec = {
    content: text(content, LIMITS.content, 'The message'),
    embed: embed && typeof embed === 'object' ? parseEmbed(embed as Record<string, unknown>) : null,
  }
  if (isEmpty(spec)) throw new SettingError('Write a message, or put something in the embed.')
  for (const t of specTexts(spec)) {
    const problem = templateError(t, context)
    if (problem) throw new SettingError(problem)
  }
  return spec
}

export function parseTemplate(raw: unknown, context: TemplateContext, max: number, name: string): string {
  const t = text(raw, max, name)
  const problem = templateError(t, context)
  if (problem) throw new SettingError(problem)
  return t
}

// ── building ─────────────────────────────────────────────────────────────────

const cut = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1)}…` : s)

interface BuildOptions {
  /** Users this message may ping. Everyone else is only shown. */
  ping?: string[]
  /** Let @everyone and @here in the message work. */
  everyone?: boolean
}

export interface BuiltMessage {
  content?: string
  embeds: EmbedBuilder[]
  allowedMentions: MessageMentionOptions
}

/** Fill in a message. Variables can make anything too long or break a link, so this makes it fit. */
export function buildMessage(spec: MessageSpec, values: Values, { ping = [], everyone = false }: BuildOptions = {}): BuiltMessage {
  const fill = (t: string, max: number) => cut(render(t, values), max).trim()
  const url = (t: string) => {
    const filled = render(t, values).trim()
    return validUrl(filled) ? filled : null
  }
  const out: BuiltMessage = {
    content: fill(spec.content, LIMITS.content) || undefined,
    embeds: [],
    // Roles written by hand in the message are pinged. Ones that come out of a variable aren't.
    allowedMentions: { parse: everyone ? ['everyone'] : [], users: ping, roles: [...new Set([...spec.content.matchAll(/<@&(\d+)>/g)].map((m) => m[1]))].slice(0, 100) },
  }
  const e = spec.embed
  if (e) {
    const embed = new EmbedBuilder()
    // Shared by everything in the embed, spent in order of importance.
    let left: number = LIMITS.total
    const take = (t: string, max: number) => {
      const filled = left > 0 ? fill(t, Math.min(max, left)) : ''
      left -= filled.length
      return filled
    }
    const title = take(e.title, LIMITS.title)
    const author = take(e.authorName, LIMITS.authorName)
    const footer = take(e.footer, LIMITS.footer)
    const description = take(e.description, LIMITS.description)
    if (title) embed.setTitle(title).setURL(url(e.url))
    if (author) embed.setAuthor({ name: author, iconURL: url(e.authorIcon) ?? undefined, url: url(e.authorUrl) ?? undefined })
    if (footer) embed.setFooter({ text: footer, iconURL: url(e.footerIcon) ?? undefined })
    if (description) embed.setDescription(description)
    for (const f of e.fields) {
      const name = take(f.name, LIMITS.fieldName)
      const value = take(f.value, LIMITS.fieldValue)
      if (name || value) embed.addFields({ name: name || '​', value: value || '-', inline: f.inline })
    }
    if (e.color) embed.setColor(parseInt(e.color.slice(1), 16))
    if (url(e.image)) embed.setImage(url(e.image))
    if (url(e.thumbnail)) embed.setThumbnail(url(e.thumbnail))
    if (e.timestamp) embed.setTimestamp()
    const d = embed.data
    if (d.title || d.description || d.author || d.footer || d.fields?.length || d.image || d.thumbnail) out.embeds.push(embed)
  }
  // Everything was a variable that turned out empty.
  if (!out.content && !out.embeds.length) out.content = '​'
  return out
}

// ── variables ────────────────────────────────────────────────────────────────

const day = (d: Date | null | undefined) => d?.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) ?? ''

function ago(d: Date): string {
  const days = Math.floor((Date.now() - d.getTime()) / 86_400_000)
  if (days < 1) return 'today'
  const [n, unit] = days < 60 ? [days, 'day'] : days < 730 ? [Math.floor(days / 30.44), 'month'] : [Math.floor(days / 365.25), 'year']
  return `${n} ${unit}${n === 1 ? '' : 's'} ago`
}

export function serverValues(guild: Guild): Values {
  const now = new Date()
  return {
    'server.name': guild.name,
    'server.id': guild.id,
    'server.memberCount': guild.memberCount.toLocaleString('en'),
    'server.icon': guild.iconURL({ size: 256 }) ?? '',
    'server.boosts': String(guild.premiumSubscriptionCount ?? 0),
    'server.owner': `<@${guild.ownerId}>`,
    date: day(now),
    time: now.toISOString().slice(11, 16),
    timestamp: `<t:${Math.floor(now.getTime() / 1000)}:f>`,
  }
}

export function userValues(user: User, member?: GuildMember | PartialGuildMember | null): Values {
  return {
    'user.mention': user.toString(),
    'user.name': member?.displayName ?? user.displayName,
    'user.username': user.username,
    'user.nickname': member?.nickname ?? '',
    'user.id': user.id,
    'user.avatar': (member ?? user).displayAvatarURL({ size: 256 }),
    'user.createdAt': day(user.createdAt),
    'user.accountAge': ago(user.createdAt),
    'user.joinedAt': day(member?.joinedAt),
    'user.roles': member ? [...member.roles.cache.values()].filter((r) => r.id !== member.guild.id).sort((a, b) => b.position - a.position).slice(0, 20).join(', ') : '',
  }
}

export const channelValues = (channel: Channel | null | undefined): Values =>
  channel ? { 'channel.mention': channel.toString(), 'channel.name': 'name' in channel ? (channel.name ?? '') : '', 'channel.id': channel.id } : {}

export function firstImage(message: Message): string {
  return (
    message.attachments.find((a) => a.contentType?.startsWith('image/'))?.url ??
    message.embeds.find((e) => e.image)?.image?.url ??
    message.embeds.find((e) => e.thumbnail)?.thumbnail?.url ??
    message.stickers.first()?.url ??
    ''
  )
}

export const messageValues = (message: Message): Values => ({
  'message.content': message.content || message.embeds[0]?.description || message.embeds[0]?.title || '',
  'message.link': message.url,
  'message.id': message.id,
  'message.image': firstImage(message),
})
