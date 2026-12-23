/** Listens to everything that happens in servers, and logs what they asked for. */
import {
  AttachmentBuilder,
  AuditLogEvent,
  ChannelType,
  Events,
  OverwriteType,
  StickerFormatType,
  type Attachment,
  type ChatInputCommandInteraction,
  type Client,
  type ClientEvents,
  type Guild,
  type GuildBasedChannel,
  type GuildMember,
  type Invite,
  type Message,
  type PartialMessage,
  type PermissionsBitField,
  type Role,
  type User,
} from 'discord.js'
import { permissionLabel } from '@/bot/command-types'
import { clip } from '@/bot/helpers/text'
import { field, num, when } from '@/bot/helpers/embeds'
import { AMBER, audit, BLUE, by, changes, doer, GREEN, post, RED, rememberAudit, target } from './log'

const quote = (text: string | null | undefined, max = 1000) => (text ? clip(text, max) : '*empty*')
const typeName = (type: ChannelType) => (ChannelType[type] ?? 'Channel').replace(/^Guild|^Public|^Private/, '').replace(/([a-z])([A-Z])/g, '$1 $2')
const isImage = (a: Attachment) => !!a.contentType?.startsWith('image/')
const place = (c: { id: string; parentId?: string | null }) => ({ id: c.id, parentId: c.parentId })

// ── messages ─────────────────────────────────────────────────────────────────

/** Keep a copy: Discord removes the file soon after its message. */
async function copies(images: Attachment[]): Promise<AttachmentBuilder[]> {
  let left = 8 * 1024 * 1024
  const files: AttachmentBuilder[] = []
  for (const a of images.slice(0, 4)) {
    if (a.size > left) continue
    const res = await fetch(a.proxyURL || a.url, { signal: AbortSignal.timeout(8000) }).catch(() => null)
    if (!res?.ok) continue
    const data = Buffer.from(await res.arrayBuffer())
    left -= data.length
    files.push(new AttachmentBuilder(data, { name: `image${files.length + 1}.${a.name.split('.').pop()?.replace(/\W/g, '') || 'png'}` }))
  }
  return files
}

async function messageDeleted(message: Message | PartialMessage) {
  const { guild, channel } = message
  if (!guild || channel.isDMBased() || message.author?.id === message.client.user.id) return
  const images = message.partial ? [] : [...message.attachments.values()].filter(isImage)
  const [text, picture] = await Promise.all([target(guild, 'message_delete', place(channel)), images.length ? target(guild, 'image_delete', place(channel)) : null])
  if (!text && !picture) return

  // Discord only writes down deletions by someone other than the author.
  const entry = message.author ? await audit(guild, AuditLogEvent.MessageDelete, message.author.id, (e) => (e.extra as { channel?: { id: string } } | null)?.channel?.id === channel.id) : null
  const files = picture ? await copies(images) : []
  const other = message.partial ? [] : [...message.attachments.values()].filter((a) => !picture || !isImage(a))
  const base = {
    color: RED,
    user: message.author,
    description: message.partial ? 'The message was sent before I was keeping track, so I don\'t know what it said.' : quote(message.content, 3500),
    fields: [
      field('Channel', channel),
      ...(message.createdTimestamp ? [field('Sent', when(message.createdTimestamp))] : []),
      ...by(entry),
      ...(other.length ? [field('Files', other.map((a) => a.name).join('\n'), false)] : []),
      ...(!message.partial && message.stickers.size ? [field('Stickers', message.stickers.map((s) => s.name).join(', '))] : []),
    ],
    ids: { Message: message.id },
  }
  if (picture) {
    await post(picture, { ...base, title: 'Image deleted', image: files.length ? `attachment://${files[0].name}` : undefined, files, fields: files.length ? base.fields : [...base.fields, field('Images', images.map((a) => a.name).join('\n'), false)] })
  }
  // One entry is enough when both go to the same channel.
  if (text && text.id !== picture?.id) await post(text, { ...base, title: 'Message deleted' })
}

async function messageEdited(before: Message | PartialMessage, after: Message) {
  const { guild, channel } = after
  if (!guild || channel.isDMBased() || after.author?.bot) return
  // Also sent when a link gets its preview, or when a message is pinned.
  if (before.partial ? !after.editedTimestamp || Date.now() - after.editedTimestamp > 60_000 : before.content === after.content) return
  const to = await target(guild, 'message_edit', place(channel))
  if (!to) return
  await post(to, {
    title: 'Message edited',
    color: AMBER,
    user: after.author,
    fields: [
      field('Before', before.partial ? '*not known: sent before I was keeping track*' : quote(before.content, 1024), false),
      field('After', quote(after.content, 1024), false),
      field('Channel', channel),
      field('Message', `[Go to the message](${after.url})`),
    ],
    ids: { Message: after.id },
  })
}

const INVITE = /(?:discord\.gg|discord(?:app)?\.com\/invite)\/([\w-]{2,32})/gi

async function inviteLinks(message: Message) {
  if (!message.guild || message.channel.isDMBased() || message.author.id === message.client.user.id) return
  const codes = [...new Set([...message.content.matchAll(INVITE)].map((m) => m[1]))].slice(0, 3)
  if (!codes.length) return
  const to = await target(message.guild, 'invite_posted', place(message.channel))
  if (!to) return
  for (const code of codes) {
    const invite = await message.client.fetchInvite(code).catch(() => null)
    await post(to, {
      title: 'Invite link posted',
      color: BLUE,
      user: message.author,
      fields: [
        field('Invite', `discord.gg/${code}`),
        field('Server', invite?.guild ? `${invite.guild.name}${invite.guild.id === message.guild.id ? ' (this server)' : ''}` : 'Invalid or expired'),
        ...(invite?.guild ? [field('Members', `${num(invite.memberCount)} (${num(invite.presenceCount)} online)`), field('Made by', invite.inviter?.tag)] : []),
        field('Channel', message.channel),
        field('Message', `[Go to the message](${message.url})`),
      ],
      ids: { Message: message.id, Server: invite?.guild?.id },
    })
  }
}

// ── members ──────────────────────────────────────────────────────────────────

/** How often each invite of a server was used, to find out which one a new member came in with. */
const inviteUses = new Map<string, Map<string, number>>()

async function readInvites(guild: Guild): Promise<Invite[]> {
  if (!guild.members.me?.permissions.has('ManageGuild')) return []
  const invites = [...(await guild.invites.fetch().catch(() => null))?.values() ?? []]
  inviteUses.set(guild.id, new Map(invites.map((i) => [i.code, i.uses ?? 0])))
  return invites
}

async function memberJoined(member: GuildMember) {
  const { guild, user } = member
  if (user.bot) {
    const to = await target(guild, 'bot_add')
    if (to) await post(to, { title: 'Bot added', color: GREEN, user, description: `${user}`, fields: by(await audit(guild, AuditLogEvent.BotAdd, user.id)) })
  }
  const to = await target(guild, 'member_join')
  if (!to) return
  const before = inviteUses.get(guild.id)
  const used = before && (await readInvites(guild)).filter((i) => (i.uses ?? 0) > (before.get(i.code) ?? 0))
  if (!before) void readInvites(guild)
  const invite = used?.length === 1 ? used[0] : null
  await post(to, {
    title: 'Member joined',
    color: GREEN,
    user,
    description: `${user}`,
    fields: [
      field('Account created', when(user.createdAt), false),
      field('Members', num(guild.memberCount)),
      ...(invite ? [field('Invite', `${invite.code}${invite.inviterId ? ` by <@${invite.inviterId}>` : ''} (${num(invite.uses)} uses)`)] : []),
    ],
  })
}

async function memberLeft(member: ClientEvents['guildMemberRemove'][0]) {
  const { guild, user } = member
  const to = await target(guild, 'member_leave')
  if (!to) return
  const entry = await audit(guild, [AuditLogEvent.MemberKick, AuditLogEvent.MemberBanAdd], member.id)
  const roles = member.roles.cache.filter((r) => r.id !== guild.id)
  await post(to, {
    title: entry ? `Member left (${entry.action === AuditLogEvent.MemberKick ? 'kicked' : 'banned'})` : 'Member left',
    color: RED,
    user,
    description: `${user}`,
    fields: [field('Joined', when(member.joinedAt), false), field('Members', num(guild.memberCount)), ...(roles.size ? [field('Roles', roles.map(String).join(' '), false)] : []), ...by(entry)],
  })
}

async function memberChanged(before: ClientEvents['guildMemberUpdate'][0], after: GuildMember) {
  const { guild, user } = after
  const log = async (key: string, actions: AuditLogEvent | null, entry: { title: string; color: number; description?: string; fields?: ReturnType<typeof field>[] }) => {
    const to = await target(guild, key)
    if (!to) return
    await post(to, { ...entry, user, fields: [...(entry.fields ?? []), ...(actions ? by(await audit(guild, actions, user.id)) : [])] })
  }

  if (before.partial) {
    // What they were before isn't known. The audit log does say which roles changed.
    if (!(await target(guild, 'member_role_add')) && !(await target(guild, 'member_role_remove'))) return
    const entry = await audit(guild, AuditLogEvent.MemberRoleUpdate, user.id)
    for (const [change, key, title, color] of [['$add', 'member_role_add', 'Role given', GREEN], ['$remove', 'member_role_remove', 'Role taken', RED]] as const) {
      const roles = entry?.changes.filter((c) => c.key === change).flatMap((c) => (c.new as { id: string }[] | undefined) ?? [])
      const to = roles?.length ? await target(guild, key) : null
      if (to) await post(to, { title, color, user, fields: [field('Roles', roles!.map((r) => `<@&${r.id}>`).join(' '), false), ...by(entry)] })
    }
    return
  }

  const added = after.roles.cache.filter((r) => !before.roles.cache.has(r.id))
  // A deleted role leaves its members too, and is logged by itself.
  const removed = before.roles.cache.filter((r) => !after.roles.cache.has(r.id) && guild.roles.cache.has(r.id))
  const timeout = (m: typeof before | GuildMember) => (m.communicationDisabledUntilTimestamp && m.communicationDisabledUntilTimestamp > Date.now() ? m.communicationDisabledUntilTimestamp : null)

  await Promise.all([
    added.size && log('member_role_add', AuditLogEvent.MemberRoleUpdate, { title: added.size > 1 ? 'Roles given' : 'Role given', color: GREEN, fields: [field('Roles', added.map(String).join(' '), false)] }),
    removed.size && log('member_role_remove', AuditLogEvent.MemberRoleUpdate, { title: removed.size > 1 ? 'Roles taken' : 'Role taken', color: RED, fields: [field('Roles', removed.map(String).join(' '), false)] }),
    before.nickname !== after.nickname && log('nickname_change', AuditLogEvent.MemberUpdate, { title: 'Nickname changed', color: AMBER, fields: changes([['Nickname', before.nickname, after.nickname]]) }),
    timeout(after) && timeout(after) !== timeout(before) && log('member_timeout', AuditLogEvent.MemberUpdate, { title: 'Member timed out', color: RED, fields: [field('Until', when(timeout(after)), false)] }),
    before.communicationDisabledUntilTimestamp && !after.communicationDisabledUntilTimestamp && log('member_timeout_end', AuditLogEvent.MemberUpdate, { title: 'Timeout removed', color: GREEN }),
    !before.premiumSince && after.premiumSince && log('member_boost', null, { title: 'Started boosting', color: GREEN, fields: [field('Boosts', num(guild.premiumSubscriptionCount))] }),
    before.premiumSince && !after.premiumSince && log('member_unboost', null, { title: 'Stopped boosting', color: RED, fields: [field('Boosts', num(guild.premiumSubscriptionCount))] }),
    before.pending && !after.pending && log('member_verified', null, { title: 'Passed the rules screening', color: GREEN }),
    before.avatar !== after.avatar && log('avatar_change', null, { title: 'Server avatar changed', color: AMBER }),
  ])
}

async function userChanged(before: ClientEvents['userUpdate'][0], after: User) {
  if (before.partial) return
  const names = changes([['Username', before.username, after.username], ['Display name', before.globalName, after.globalName]])
  const avatar = before.avatar !== after.avatar
  if (!names.length && !avatar) return
  for (const guild of after.client.guilds.cache.values()) {
    if (!guild.members.cache.has(after.id)) continue
    const [name, picture] = await Promise.all([names.length ? target(guild, 'username_change') : null, avatar ? target(guild, 'avatar_change') : null])
    if (name) await post(name, { title: 'Name changed', color: AMBER, user: after, fields: names })
    if (picture) await post(picture, { title: 'Avatar changed', color: AMBER, user: after, fields: [field('Before', `[Old avatar](${before.displayAvatarURL({ size: 256 })})`)] })
  }
}

// ── roles and channels ───────────────────────────────────────────────────────

const permissionChanges = (before: Readonly<PermissionsBitField>, after: Readonly<PermissionsBitField>) => {
  const list = (names: readonly Parameters<typeof permissionLabel>[0][]) => names.map(permissionLabel).join(', ')
  const lost = after.missing(before, false) // in `before`, not in `after`
  const gained = before.missing(after, false)
  return [...(gained.length ? [field('Permissions given', list(gained), false)] : []), ...(lost.length ? [field('Permissions taken', list(lost), false)] : [])]
}

async function roleChanged(before: Role, after: Role) {
  const to = await target(after.guild, 'role_update')
  if (!to) return
  const fields = [
    ...changes([
      ['Name', before.name, after.name],
      ['Colour', before.hexColor, after.hexColor],
      ['Shown separately', before.hoist, after.hoist],
      ['Anyone can mention', before.mentionable, after.mentionable],
      ['Icon', before.unicodeEmoji ?? before.icon, after.unicodeEmoji ?? after.icon],
    ]),
    ...permissionChanges(before.permissions, after.permissions),
  ]
  // Moving one role changes the position of many others, which isn't worth an entry.
  if (!fields.length) return
  const entry = await audit(after.guild, AuditLogEvent.RoleUpdate, after.id)
  await post(to, { title: 'Role updated', color: AMBER, user: await doer(after.guild, entry), description: `${after}`, fields: [...fields, ...by(entry)], ids: { User: undefined, Role: after.id } })
}

function overwriteChanges(before: GuildBasedChannel, after: GuildBasedChannel) {
  if (!('permissionOverwrites' in before) || !('permissionOverwrites' in after)) return []
  const [a, b] = [before.permissionOverwrites.cache, after.permissionOverwrites.cache]
  const changed = [...new Set([...a.keys(), ...b.keys()])].filter((id) => a.get(id)?.allow.bitfield !== b.get(id)?.allow.bitfield || a.get(id)?.deny.bitfield !== b.get(id)?.deny.bitfield)
  return changed.slice(0, 8).map((id) => {
    const overwrite = b.get(id) ?? a.get(id)!
    const name = overwrite.type === OverwriteType.Member ? `<@${id}>` : id === after.guild.id ? '@everyone' : `<@&${id}>`
    const now = b.get(id)
    const list = (p: Readonly<PermissionsBitField> | undefined) => p?.toArray().map(permissionLabel).join(', ') || 'none'
    return field('Permissions', now ? `${name}\nAllowed: ${list(now.allow)}\nDenied: ${list(now.deny)}` : `${name}: no longer set`, false)
  })
}

async function channelChanged(before: GuildBasedChannel, after: GuildBasedChannel) {
  const to = await target(after.guild, 'channel_update', { id: after.id, parentId: after.parentId })
  if (!to) return
  const get = (c: GuildBasedChannel, key: string) => (key in c ? (c as unknown as Record<string, unknown>)[key] : undefined)
  const pair = (label: string, key: string): [string, unknown, unknown] => [label, get(before, key), get(after, key)]
  const fields = [
    ...changes([
      pair('Name', 'name'),
      ['Type', typeName(before.type), typeName(after.type)],
      ['Category', before.parent?.name, after.parent?.name],
      pair('Topic', 'topic'),
      pair('Age restricted', 'nsfw'),
      pair('Slow mode (seconds)', 'rateLimitPerUser'),
      pair('Bitrate', 'bitrate'),
      pair('User limit', 'userLimit'),
      pair('Voice region', 'rtcRegion'),
    ]),
    ...overwriteChanges(before, after),
  ]
  if (!fields.length) return
  const entry = await audit(after.guild, [AuditLogEvent.ChannelUpdate, AuditLogEvent.ChannelOverwriteCreate, AuditLogEvent.ChannelOverwriteUpdate, AuditLogEvent.ChannelOverwriteDelete], after.id)
  await post(to, { title: 'Channel updated', color: AMBER, user: await doer(after.guild, entry), description: `${after}`, fields: [...fields, ...by(entry)], ids: { User: undefined, Channel: after.id } })
}

// ── voice ────────────────────────────────────────────────────────────────────

async function voiceChanged(before: ClientEvents['voiceStateUpdate'][0], after: ClientEvents['voiceStateUpdate'][1]) {
  const { guild } = after
  const user = after.member?.user ?? before.member?.user
  if (!user) return
  const [from, into] = [before.channel, after.channel]
  const log = async (key: string, about: typeof from, entry: Parameters<typeof post>[1]) => {
    const to = await target(guild, key, about && place(about))
    if (to) await post(to, { ...entry, user, ids: { Channel: about?.id } })
  }

  if (before.channelId !== after.channelId) {
    if (!from && into) await log('voice_join', into, { title: 'Joined voice', color: GREEN, fields: [field('Channel', into)] })
    else if (from && !into) await log('voice_leave', from, { title: 'Left voice', color: RED, fields: [field('Channel', from)] })
    else if (from && into) await log('voice_move', into, { title: 'Moved voice channel', color: AMBER, fields: [field('From', from), field('To', into)] })
    return
  }
  if (before.serverMute !== after.serverMute || before.serverDeaf !== after.serverDeaf) {
    if (await target(guild, 'voice_mod', into && place(into))) {
      await log('voice_mod', into, {
        title: 'Voice moderation',
        color: AMBER,
        fields: [...changes([['Server muted', !!before.serverMute, !!after.serverMute], ['Server deafened', !!before.serverDeaf, !!after.serverDeaf]]), ...by(await audit(guild, AuditLogEvent.MemberUpdate, user.id))],
      })
    }
  }
  if (!!before.streaming !== !!after.streaming || !!before.selfVideo !== !!after.selfVideo) {
    await log('voice_stream', into, { title: 'Streaming or video', color: BLUE, fields: [...changes([['Streaming', !!before.streaming, !!after.streaming], ['Camera', !!before.selfVideo, !!after.selfVideo]]), ...(into ? [field('Channel', into)] : [])] })
  }
}

// ── things only the audit log tells ──────────────────────────────────────────

async function fromAudit(entry: ClientEvents['guildAuditLogEntryCreate'][0], guild: Guild) {
  rememberAudit(guild, entry)
  const who = async (id: string | null) => (id ? guild.client.users.fetch(id).catch(() => null) : null)
  switch (entry.action) {
    case AuditLogEvent.MemberKick: {
      const to = await target(guild, 'member_kick')
      if (to) await post(to, { title: 'Member kicked', color: RED, user: await who(entry.targetId), description: `<@${entry.targetId}>`, fields: by(entry) })
      return
    }
    case AuditLogEvent.MemberPrune: {
      const to = await target(guild, 'member_kick')
      if (to) await post(to, { title: 'Inactive members pruned', color: RED, fields: [field('Removed', num((entry.extra as { removed?: number } | null)?.removed)), ...by(entry)] })
      return
    }
    case AuditLogEvent.MessagePin:
    case AuditLogEvent.MessageUnpin: {
      const extra = entry.extra as { channel?: { id: string }; messageId?: string } | null
      const to = await target(guild, 'message_pin', extra?.channel)
      if (!to) return
      await post(to, {
        title: entry.action === AuditLogEvent.MessagePin ? 'Message pinned' : 'Message unpinned',
        color: BLUE,
        user: await who(entry.targetId),
        fields: [...(extra?.channel ? [field('Channel', `<#${extra.channel.id}>`), field('Message', `[Go to the message](https://discord.com/channels/${guild.id}/${extra.channel.id}/${extra.messageId})`)] : []), ...by(entry)],
      })
      return
    }
    case AuditLogEvent.WebhookCreate:
    case AuditLogEvent.WebhookUpdate:
    case AuditLogEvent.WebhookDelete: {
      const to = await target(guild, 'webhook_update')
      const verb = { [AuditLogEvent.WebhookCreate]: 'created', [AuditLogEvent.WebhookUpdate]: 'updated', [AuditLogEvent.WebhookDelete]: 'deleted' }[entry.action]
      const name = (entry.target as { name?: string } | null)?.name
      if (to) await post(to, { title: `Webhook ${verb}`, color: AMBER, user: await doer(guild, entry), fields: [field('Name', name), ...by(entry)], ids: { User: undefined, Webhook: entry.targetId } })
      return
    }
    case AuditLogEvent.IntegrationCreate:
    case AuditLogEvent.IntegrationUpdate:
    case AuditLogEvent.IntegrationDelete: {
      const to = await target(guild, 'integrations_update')
      const verb = { [AuditLogEvent.IntegrationCreate]: 'added', [AuditLogEvent.IntegrationUpdate]: 'updated', [AuditLogEvent.IntegrationDelete]: 'removed' }[entry.action]
      if (to) await post(to, { title: `Integration ${verb}`, color: AMBER, user: await doer(guild, entry), fields: [field('Name', (entry.target as { name?: string } | null)?.name), ...by(entry)], ids: { User: undefined, Integration: entry.targetId } })
      return
    }
  }
}

/** Log that someone used one of the bot's moderation commands. */
export async function logModCommand(ctx: ChatInputCommandInteraction): Promise<void> {
  if (!ctx.inCachedGuild()) return
  const to = await target(ctx.guild, 'mod_command', ctx.channel && { id: ctx.channel.id, parentId: ctx.channel.parentId })
  if (to) await post(to, { title: 'Moderator command', color: BLUE, user: ctx.user, description: `\`${clip(ctx.toString().replaceAll('`', "'"), 1000)}\``, fields: ctx.channel ? [field('Channel', ctx.channel)] : [] })
}

// ── wiring ───────────────────────────────────────────────────────────────────

export function registerLogging(client: Client) {
  /** Listen without ever letting a problem with logging get in the way of the rest. */
  const on = <K extends keyof ClientEvents>(event: K, run: (...args: ClientEvents[K]) => Promise<unknown>) =>
    client.on(event, ((...args: ClientEvents[K]) => void run(...args).catch((err) => console.error(`Logging ${event} failed:`, err))) as never)

  /** Something that was made or deleted: look up who did it, and log it. */
  const simple = async (guild: Guild | null, key: string, action: AuditLogEvent, id: string, entry: Omit<Parameters<typeof post>[1], 'ids'>, idName: string, about?: { id: string; parentId?: string | null }) => {
    const to = guild && (await target(guild, key, about))
    if (!to) return
    const found = await audit(guild, action, id)
    await post(to, { ...entry, user: await doer(guild, found), fields: [...(entry.fields ?? []), ...by(found)], ids: { User: undefined, [idName]: id } })
  }

  on(Events.GuildAuditLogEntryCreate, fromAudit)

  on(Events.MessageDelete, messageDeleted)
  on(Events.MessageUpdate, messageEdited)
  on(Events.MessageCreate, inviteLinks)
  on(Events.MessageBulkDelete, async (messages, channel) => {
    const to = await target(channel.guild, 'message_bulk_delete', place(channel))
    if (!to) return
    const lines = [...messages.values()]
      .sort((a, b) => Number(BigInt(a.id) - BigInt(b.id)))
      .map((m) => (m.partial ? `[${new Date(m.createdTimestamp ?? 0).toISOString()}] (not known) ${m.id}` : `[${m.createdAt.toISOString()}] ${m.author.tag}: ${m.content}${m.attachments.map((a) => ` [file: ${a.name}]`).join('')}`))
    await post(to, {
      title: 'Messages bulk deleted',
      color: RED,
      fields: [field('Channel', channel), field('Messages', num(messages.size)), ...by(await audit(channel.guild, AuditLogEvent.MessageBulkDelete, channel.id))],
      files: [new AttachmentBuilder(Buffer.from(lines.join('\n')), { name: 'messages.txt' })],
      ids: { Channel: channel.id },
    })
  })
  const cleared = async (message: Message | PartialMessage, what: string) => {
    if (!message.guild || message.channel.isDMBased()) return
    const to = await target(message.guild, 'reactions_clear', place(message.channel))
    if (to) await post(to, { title: 'Reactions cleared', color: RED, user: message.author, fields: [field('Reactions', what), field('Channel', message.channel), field('Message', `[Go to the message](${message.url})`)], ids: { Message: message.id } })
  }
  on(Events.MessageReactionRemoveAll, (message, reactions) => cleared(message, reactions.map((r) => `${r.emoji} ${r.count ?? ''}`).join(' ') || 'all'))
  on(Events.MessageReactionRemoveEmoji, (reaction) => cleared(reaction.message, `${reaction.emoji}`))

  on(Events.GuildMemberAdd, memberJoined)
  on(Events.GuildMemberRemove, memberLeft)
  on(Events.GuildMemberUpdate, memberChanged)
  on(Events.UserUpdate, userChanged)
  on(Events.GuildBanAdd, async ({ guild, user }) => {
    const to = await target(guild, 'member_ban')
    if (to) await post(to, { title: 'Member banned', color: RED, user, description: `${user}`, fields: by(await audit(guild, AuditLogEvent.MemberBanAdd, user.id)) })
  })
  on(Events.GuildBanRemove, async ({ guild, user }) => {
    const to = await target(guild, 'member_unban')
    if (to) await post(to, { title: 'Member unbanned', color: GREEN, user, description: `${user}`, fields: by(await audit(guild, AuditLogEvent.MemberBanRemove, user.id)) })
  })
  on(Events.AutoModerationActionExecution, async (run) => {
    const to = await target(run.guild, 'automod_action', run.channel && { id: run.channel.id, parentId: run.channel.parentId })
    // One message can set off several actions of a rule. Blocking it, or the first alert, is enough.
    if (!to || !run.content) return
    const user = run.user ?? (await run.guild.client.users.fetch(run.userId).catch(() => null))
    await post(to, {
      title: 'AutoMod',
      color: RED,
      user,
      description: quote(run.content, 1500),
      fields: [field('Rule', run.autoModerationRule?.name), field('Matched', run.matchedKeyword ?? run.matchedContent), ...(run.channelId ? [field('Channel', `<#${run.channelId}>`)] : []), field('Action', ['', 'Blocked the message', 'Sent an alert', 'Timed out the member', 'Blocked the member'][run.action.type] ?? 'Other')],
    })
  })

  on(Events.GuildRoleCreate, (r) => simple(r.guild, 'role_create', AuditLogEvent.RoleCreate, r.id, { title: 'Role created', color: GREEN, description: `${r} (${r.name})` }, 'Role'))
  on(Events.GuildRoleDelete, (r) =>
    simple(r.guild, 'role_delete', AuditLogEvent.RoleDelete, r.id, { title: 'Role deleted', color: RED, description: `@${r.name}`, fields: [field('Colour', r.hexColor), field('Created', when(r.createdAt))] }, 'Role'),
  )
  on(Events.GuildRoleUpdate, roleChanged)

  on(Events.ChannelCreate, (c) =>
    simple(c.guild, 'channel_create', AuditLogEvent.ChannelCreate, c.id, { title: 'Channel created', color: GREEN, description: `${c} (${c.name})`, fields: [field('Type', typeName(c.type)), field('Category', c.parent?.name)] }, 'Channel', place(c)),
  )
  on(Events.ChannelDelete, async (c) => {
    if (c.isDMBased()) return
    await simple(c.guild, 'channel_delete', AuditLogEvent.ChannelDelete, c.id, { title: 'Channel deleted', color: RED, description: `#${c.name}`, fields: [field('Type', typeName(c.type)), field('Category', c.parent?.name), field('Created', when(c.createdAt), false)] }, 'Channel', place(c))
  })
  on(Events.ChannelUpdate, async (a, b) => {
    if (!a.isDMBased() && !b.isDMBased()) await channelChanged(a, b)
  })
  on(Events.ThreadCreate, async (t, isNew) => {
    // Also sent when the bot is added to an old thread.
    if (!isNew) return
    const to = await target(t.guild, 'thread_create', place(t))
    if (to) await post(to, { title: 'Thread created', color: GREEN, user: t.ownerId ? await t.client.users.fetch(t.ownerId).catch(() => null) : null, description: `${t} (${t.name})`, fields: [field('In', t.parent)], ids: { Thread: t.id } })
  })
  on(Events.ThreadDelete, (t) => simple(t.guild, 'thread_delete', AuditLogEvent.ThreadDelete, t.id, { title: 'Thread deleted', color: RED, description: t.name, fields: [field('In', t.parent)] }, 'Thread', place(t)))
  on(Events.ThreadUpdate, async (a, b) => {
    const to = await target(b.guild, 'thread_update', place(b))
    const fields = changes([['Name', a.name, b.name], ['Archived', a.archived, b.archived], ['Locked', a.locked, b.locked], ['Slow mode (seconds)', a.rateLimitPerUser, b.rateLimitPerUser]])
    if (to && fields.length) await post(to, { title: 'Thread updated', color: AMBER, description: `${b}`, fields: [...fields, ...by(await audit(b.guild, AuditLogEvent.ThreadUpdate, b.id))], ids: { Thread: b.id } })
  })

  on(Events.GuildEmojiCreate, (e) => simple(e.guild, 'emoji_create', AuditLogEvent.EmojiCreate, e.id, { title: 'Emoji created', color: GREEN, description: `${e} \`:${e.name}:\``, image: e.imageURL() }, 'Emoji'))
  on(Events.GuildEmojiDelete, (e) => simple(e.guild, 'emoji_delete', AuditLogEvent.EmojiDelete, e.id, { title: 'Emoji deleted', color: RED, description: `\`:${e.name}:\``, image: e.imageURL() }, 'Emoji'))
  on(Events.GuildEmojiUpdate, async (a, b) => {
    const fields = changes([['Name', a.name, b.name]])
    if (fields.length) await simple(b.guild, 'emoji_update', AuditLogEvent.EmojiUpdate, b.id, { title: 'Emoji renamed', color: AMBER, description: `${b}`, fields }, 'Emoji')
  })
  // Discord can't show the animated vector format as an image.
  const sticker = (s: ClientEvents['stickerCreate'][0]) => (s.format === StickerFormatType.Lottie ? undefined : s.url)
  on(Events.GuildStickerCreate, (s) => simple(s.guild, 'sticker_create', AuditLogEvent.StickerCreate, s.id, { title: 'Sticker created', color: GREEN, description: s.name, image: sticker(s) }, 'Sticker'))
  on(Events.GuildStickerDelete, (s) => simple(s.guild, 'sticker_delete', AuditLogEvent.StickerDelete, s.id, { title: 'Sticker deleted', color: RED, description: s.name, image: sticker(s) }, 'Sticker'))
  on(Events.GuildStickerUpdate, async (a, b) => {
    const fields = changes([['Name', a.name, b.name], ['Description', a.description, b.description], ['Emoji', a.tags, b.tags]])
    if (fields.length) await simple(b.guild, 'sticker_update', AuditLogEvent.StickerUpdate, b.id, { title: 'Sticker updated', color: AMBER, description: b.name, fields }, 'Sticker')
  })
  on(Events.GuildSoundboardSoundCreate, (s) => simple(s.guild, 'sound_create', AuditLogEvent.SoundboardSoundCreate, s.soundId, { title: 'Sound created', color: GREEN, description: s.name }, 'Sound'))
  on(Events.GuildSoundboardSoundDelete, async (s) => {
    if ('guild' in s) await simple(s.guild, 'sound_delete', AuditLogEvent.SoundboardSoundDelete, s.soundId, { title: 'Sound deleted', color: RED, description: s.name ?? 'Name not known' }, 'Sound')
  })
  on(Events.GuildSoundboardSoundUpdate, async (a, b) => {
    const fields = changes([['Name', a?.name, b.name], ['Volume', a?.volume, b.volume], ['Emoji', a?.emoji, b.emoji]])
    if (fields.length) await simple(b.guild, 'sound_update', AuditLogEvent.SoundboardSoundUpdate, b.soundId, { title: 'Sound updated', color: AMBER, description: b.name, fields }, 'Sound')
  })

  on(Events.VoiceStateUpdate, voiceChanged)
  on(Events.StageInstanceCreate, (s) => simple(s.guild, 'stage_start', AuditLogEvent.StageInstanceCreate, s.id, { title: 'Stage started', color: GREEN, description: s.topic, fields: [field('Channel', `<#${s.channelId}>`)] }, 'Stage'))
  on(Events.StageInstanceDelete, (s) => simple(s.guild, 'stage_end', AuditLogEvent.StageInstanceDelete, s.id, { title: 'Stage ended', color: RED, description: s.topic, fields: [field('Channel', `<#${s.channelId}>`)] }, 'Stage'))

  on(Events.GuildUpdate, async (a, b) => {
    const to = await target(b, 'server_update')
    if (!to) return
    const name = (id: string | null) => id && `<#${id}>`
    const fields = changes([
      ['Name', a.name, b.name],
      ['Description', a.description, b.description],
      ['Owner', `<@${a.ownerId}>`, `<@${b.ownerId}>`],
      ['Icon', a.iconURL(), b.iconURL()],
      ['Banner', a.bannerURL(), b.bannerURL()],
      ['Vanity link', a.vanityURLCode, b.vanityURLCode],
      ['Verification level', a.verificationLevel, b.verificationLevel],
      ['Media filter', a.explicitContentFilter, b.explicitContentFilter],
      ['Two-factor for moderators', !!a.mfaLevel, !!b.mfaLevel],
      ['AFK channel', name(a.afkChannelId), name(b.afkChannelId)],
      ['System messages channel', name(a.systemChannelId), name(b.systemChannelId)],
      ['Rules channel', name(a.rulesChannelId), name(b.rulesChannelId)],
      ['Boost level', a.premiumTier, b.premiumTier],
    ])
    if (!fields.length) return
    const entry = await audit(b, AuditLogEvent.GuildUpdate, b.id)
    await post(to, { title: 'Server updated', color: AMBER, user: await doer(b, entry), fields: [...fields, ...by(entry)], ids: { User: undefined } })
  })
  on(Events.InviteCreate, async (invite) => {
    const guild = invite.guild && client.guilds.cache.get(invite.guild.id)
    if (!guild) return
    inviteUses.get(guild.id)?.set(invite.code, invite.uses ?? 0)
    const to = await target(guild, 'invite_create')
    if (!to) return
    await post(to, {
      title: 'Invite created',
      color: GREEN,
      user: invite.inviter,
      fields: [field('Invite', invite.url), field('Channel', invite.channelId && `<#${invite.channelId}>`), field('Uses', invite.maxUses || 'Unlimited'), field('Expires', invite.expiresAt ? when(invite.expiresAt) : 'Never'), field('Temporary membership', invite.temporary ? 'yes' : 'no')],
    })
  })
  on(Events.InviteDelete, async (invite) => {
    const guild = invite.guild && client.guilds.cache.get(invite.guild.id)
    const to = guild && (await target(guild, 'invite_delete'))
    if (to) await post(to, { title: 'Invite deleted', color: RED, fields: [field('Invite', invite.code), field('Channel', invite.channelId && `<#${invite.channelId}>`), ...by(await audit(guild, AuditLogEvent.InviteDelete, null, (e) => e.changes.some((c) => c.key === 'code' && c.old === invite.code)))] })
  })
  on(Events.GuildScheduledEventCreate, (e) =>
    simple(e.guild, 'event_create', AuditLogEvent.GuildScheduledEventCreate, e.id, { title: 'Event created', color: GREEN, description: `**${e.name}**\n${clip(e.description ?? '', 1000)}`, fields: [field('Starts', when(e.scheduledStartAt)), field('Where', e.channelId ? `<#${e.channelId}>` : e.entityMetadata?.location)] }, 'Event'),
  )
  on(Events.GuildScheduledEventDelete, (e) => simple(e.guild, 'event_delete', AuditLogEvent.GuildScheduledEventDelete, e.id, { title: 'Event deleted', color: RED, description: e.name ?? 'Name not known' }, 'Event'))
  on(Events.GuildScheduledEventUpdate, async (a, b) => {
    const status = ['', 'scheduled', 'running', 'ended', 'cancelled']
    const fields = changes([
      ['Name', a?.name, b.name],
      ['Description', a?.description, b.description],
      ['Status', a?.status && status[a.status], status[b.status]],
      ['Starts', a?.scheduledStartAt && when(a.scheduledStartAt), when(b.scheduledStartAt)],
      ['Where', a?.channelId ? `<#${a.channelId}>` : a?.entityMetadata?.location, b.channelId ? `<#${b.channelId}>` : b.entityMetadata?.location],
    ])
    if (a && fields.length) await simple(b.guild, 'event_update', AuditLogEvent.GuildScheduledEventUpdate, b.id, { title: 'Event updated', color: AMBER, description: b.name, fields }, 'Event')
  })
  on(Events.AutoModerationRuleCreate, (r) => simple(r.guild, 'automod_rule', AuditLogEvent.AutoModerationRuleCreate, r.id, { title: 'AutoMod rule created', color: GREEN, description: r.name }, 'Rule'))
  on(Events.AutoModerationRuleUpdate, (_, r) => simple(r.guild, 'automod_rule', AuditLogEvent.AutoModerationRuleUpdate, r.id, { title: `AutoMod rule updated${r.enabled ? '' : ' (off)'}`, color: AMBER, description: r.name }, 'Rule'))
  on(Events.AutoModerationRuleDelete, (r) => simple(r.guild, 'automod_rule', AuditLogEvent.AutoModerationRuleDelete, r.id, { title: 'AutoMod rule deleted', color: RED, description: r.name }, 'Rule'))

  // Which invite someone used can only be told by comparing with before.
  client.once(Events.ClientReady, async () => {
    for (const guild of client.guilds.cache.values()) if (await target(guild, 'member_join').catch(() => null)) await readInvites(guild)
  })
}
