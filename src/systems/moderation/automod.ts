/** Automod: catches spam, raids and messages that aren't allowed, and punishes by the server's settings. */
import { PermissionFlagsBits, type AutoModerationActionExecution, type Guild, type GuildMember, type Message } from 'discord.js'
import { NO_PINGS } from '@/bot/helpers/replies'
import { serverHasPremium } from '@/lib/discord/servers'
import { managesServer, staffStatus } from '@/systems/staff/staff'
import { plain } from '@/systems/autodelete/swears'
import { modSetup, punish } from './cases'
import { postReport } from './reports'
import { AUTOMOD_MODULES, type AutomodActions, type AutomodBase, type AutomodModule, type AutomodSettings, type SpecialKind } from './types'

/** Recent things by member, kept for a few minutes. */
class Recent<T> {
  private readonly items = new Map<string, { at: number; value: T }[]>()
  add(key: string, value: T, keepMs: number): { at: number; value: T }[] {
    const now = Date.now()
    const list = (this.items.get(key) ?? []).filter((x) => now - x.at < keepMs)
    list.push({ at: now, value })
    this.items.set(key, list)
    if (this.items.size > 20_000) for (const [k, v] of this.items) if (!v.some((x) => now - x.at < keepMs)) this.items.delete(k)
    return list
  }
  clear(key: string) {
    this.items.delete(key)
  }
}

const messages = new Recent<{ content: string; files: number; channelId: string }>()
const caught = new Recent<string>()
const joins = new Recent<string>()
/** Servers in a raid, until then. */
const raids = new Map<string, number>()

const INVITE = /(?:discord(?:app)?\.com\/invite|discord\.gg|dsc\.gg)\/([\w-]+)/i
const LINK = /https?:\/\/([^\s/<>]+)/gi
const EMOJI = /<a?:\w+:\d+>|\p{Extended_Pictographic}/gu
const ZALGO = /[\u0300-\u036f\u0489]{3,}/

const exempt = (m: AutomodBase, message: Message<true>) =>
  m.exemptChannels.some((id) => id === message.channelId || id === (message.channel.isThread() ? message.channel.parentId : null)) || m.exemptRoles.some((id) => message.member?.roles.cache.has(id))

const escape = (w: string) => plain(w).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const hasWord = (flat: string, words: string[]) => words.some((w) => new RegExp(`(^|\\W)${escape(w)}($|\\W)`).test(flat))

/** What a message has, for channels that only allow some things. */
function kinds(message: Message<true>): Set<SpecialKind> {
  const found = new Set<SpecialKind>()
  for (const file of message.attachments.values()) {
    const type = file.contentType ?? ''
    found.add(type.startsWith('image/') ? 'images' : type.startsWith('video/') ? 'videos' : 'files')
  }
  if (message.stickers.size) found.add('stickers')
  let rest = message.content
  if (LINK.test(rest)) found.add('links')
  LINK.lastIndex = 0
  rest = rest.replace(LINK, '')
  if (EMOJI.test(rest)) found.add('emojis')
  rest = rest.replace(EMOJI, '')
  if (rest.trim()) found.add('text')
  return found
}

interface Caught {
  module: AutomodModule
  /** Other actions than the module's own, for a word group. */
  actions?: AutomodActions
  label?: string
}

/** Which module caught a message, if any. */
async function check(a: AutomodSettings, message: Message<true>): Promise<Caught | null> {
  const found = await checkModule(a, message)
  return typeof found === 'string' ? { module: found } : found
}

async function checkModule(a: AutomodSettings, message: Message<true>): Promise<AutomodModule | Caught | null> {
  const text = message.content
  const key = `${message.guildId}:${message.author.id}`
  const keep = Math.max(a.spam.seconds, a.duplicates.seconds, a.attachments.seconds, a.channelSpam.seconds) * 1000
  const recent = messages.add(key, { content: text.toLowerCase().trim(), files: message.attachments.size, channelId: message.channelId }, keep)
  const within = (s: number) => recent.filter((x) => Date.now() - x.at < s * 1000)
  const on = (k: AutomodModule) => a[k].enabled && !exempt(a[k], message)

  if (on('spam') && within(a.spam.seconds).length >= a.spam.messages) return 'spam'
  if (on('duplicates') && text.trim() && within(a.duplicates.seconds).filter((x) => x.value.content === text.toLowerCase().trim()).length >= a.duplicates.count) return 'duplicates'
  if (on('channelSpam') && text.trim()) {
    const same = within(a.channelSpam.seconds).filter((x) => x.value.content === text.toLowerCase().trim())
    if (new Set(same.map((x) => x.value.channelId)).size >= a.channelSpam.channels) return 'channelSpam'
  }
  if (on('attachments') && within(a.attachments.seconds).reduce((n, x) => n + x.value.files, 0) > a.attachments.max) return 'attachments'
  if (on('characters') && text.length > a.characters.max) return 'characters'
  if (on('polls') && message.poll) return 'polls'
  if (a.special.enabled && !exempt(a.special, message)) {
    const parent = message.channel.isThread() ? message.channel.parentId : null
    const rule = a.special.channels.find((c) => c.channelId === message.channelId || c.channelId === parent)
    if (rule && [...kinds(message)].some((k) => !rule.allow.includes(k))) return 'special'
  }
  if (on('mentions') && message.mentions.users.size + message.mentions.roles.size > a.mentions.max) return 'mentions'
  if (on('caps')) {
    const letters = text.replace(/[^\p{L}]/gu, '')
    if (letters.length >= a.caps.minLength && (letters.replace(/[^\p{Lu}]/gu, '').length / letters.length) * 100 >= a.caps.percent) return 'caps'
  }
  if (on('emojis') && (text.match(EMOJI)?.length ?? 0) > a.emojis.max) return 'emojis'
  if (on('newlines') && text.split('\n').length > a.newlines.max) return 'newlines'
  if (on('zalgo') && ZALGO.test(text)) return 'zalgo'
  if (on('invites')) {
    const code = text.match(INVITE)?.[1]
    if (code) {
      const own = a.invites.allowOwn && (await message.client.fetchInvite(code).then((i) => i.guild?.id === message.guildId).catch(() => false))
      if (!own) return 'invites'
    }
  }
  if (on('links')) {
    const hosts = [...text.matchAll(LINK)].map((m) => m[1].toLowerCase().replace(/^www\./, ''))
    const listed = (h: string) => a.links.domains.some((d) => h === d || h.endsWith(`.${d}`))
    if (hosts.some((h) => (a.links.mode === 'block' ? a.links.domains.length === 0 || listed(h) : !listed(h)))) return 'links'
  }
  if (on('words')) {
    const flat = plain(text)
    const group = a.words.groups.find((g) => g.words.length && hasWord(flat, g.words))
    if (group) return { module: 'words', actions: group.actions, label: group.name }
    if (a.words.words.length && hasWord(flat, a.words.words)) return 'words'
  }
  return null
}

/** Times each member was caught by each module, for the stronger steps. */
const caughtBy = new Recent<string>()

/** Do what the module says, and more when they keep being caught. */
async function act(guild: Guild, a: AutomodSettings, found: Caught, message: Message<true>): Promise<AutomodActions> {
  const { module } = found
  const base0 = a[module]
  const label = found.label ?? AUTOMOD_MODULES[module].label
  // The highest step they reached counts instead of the module's own actions.
  let actions = found.actions ?? base0.actions
  if (base0.steps.length) {
    const longest = Math.max(...base0.steps.map((st) => st.minutes)) * 60_000
    const times = caughtBy.add(`${guild.id}:${message.author.id}:${module}`, module, longest)
    const step = [...base0.steps].reverse().find((st) => times.filter((t) => Date.now() - t.at < st.minutes * 60_000).length >= st.times)
    if (step) actions = step.actions
  }
  const m = { ...base0, actions }
  if (m.actions.delete) await message.delete().catch(() => null)
  if (m.actions.notify && message.channel.isSendable()) {
    const note = await message.channel.send({ content: `${message.author}, that isn't allowed here (${label.toLowerCase()}).`, allowedMentions: { users: [message.author.id] } }).catch(() => null)
    if (note) setTimeout(() => void note.delete().catch(() => null), 6000)
  }
  if (module === 'spam' || module === 'duplicates' || module === 'attachments' || module === 'channelSpam') messages.clear(`${guild.id}:${message.author.id}`)
  const evidence = { content: message.content.slice(0, 1500), attachments: [...message.attachments.values()].map((x) => x.url).slice(0, 5), messageUrl: m.actions.delete ? undefined : message.url }
  const base = { user: message.author, moderator: null, auto: `automod:${module}`, reason: `Automod: ${label.toLowerCase()}`, evidence }
  const run = (p: Promise<unknown>) => p.catch((err) => console.warn(`Automod of ${guild.name} couldn't punish:`, (err as Error).message))
  if (m.actions.dm) await message.author.send(m.actions.dm.slice(0, 2000).replaceAll('${server.name}', guild.name).replaceAll('${rule}', label)).catch(() => null)
  if (m.actions.roleId && message.member) await message.member.roles.add(m.actions.roleId, `Automod: ${label.toLowerCase()}`).catch(() => null)
  if (m.actions.report) await run(postReport(guild, { reporter: null, user: message.author, reason: `Automod: ${label.toLowerCase()}`, content: message.content, messageUrl: m.actions.delete ? null : message.url }))
  if (m.actions.ban) return run(punish(guild, { ...base, type: 'ban' })).then(() => actions)
  if (m.actions.kick) return run(punish(guild, { ...base, type: 'kick' })).then(() => actions)
  if (m.actions.mute) await run(punish(guild, { ...base, type: 'mute', duration: m.actions.mute * 60 }))
  if (m.actions.warn) await run(punish(guild, { ...base, type: 'warn' }))
  if (a.escalate.enabled) {
    const times = caught.add(`${guild.id}:${message.author.id}`, module, a.escalate.minutes * 60_000)
    if (times.length >= a.escalate.count) {
      caught.clear(`${guild.id}:${message.author.id}`)
      const e = a.escalate
      await run(punish(guild, { ...base, type: e.action, reason: `Automod: caught ${times.length} times in ${e.minutes} minutes`, duration: e.action === 'mute' || e.action === 'tempban' ? e.duration * 60 : null }))
    }
  }
  return actions
}

/** Staff and people who manage the server aren't checked. */
async function trusted(member: GuildMember | null): Promise<boolean> {
  if (!member) return false
  if (managesServer(member) || member.permissions.has(PermissionFlagsBits.ManageMessages)) return true
  return (await staffStatus(member)).staff
}

/** A guard: true when the message was caught and deleted, so other systems leave it alone. */
export async function automodMessage(message: Message<true>): Promise<boolean> {
  const { settings } = await modSetup(message.guildId)
  if (!settings.enabled) return false
  const a = settings.automod
  if (!Object.keys(AUTOMOD_MODULES).some((k) => a[k as AutomodModule].enabled)) return false
  if (!(await serverHasPremium(message.guild)).active || (await trusted(message.member))) return false
  const found = await check(a, message)
  if (!found) return false
  return (await act(message.guild, a, found, message)).delete
}

/** Many accounts joining at once. True when this member was removed. */
export async function automodJoin(member: GuildMember): Promise<boolean> {
  const { settings } = await modSetup(member.guild.id)
  const raid = settings.automod.raid
  if (!settings.enabled || !raid.enabled || member.user.bot) return false
  const guild = member.guild
  const recent = joins.add(guild.id, member.id, raid.seconds * 1000)
  const now = Date.now()
  if ((raids.get(guild.id) ?? 0) < now && recent.length >= raid.joins) {
    if (!(await serverHasPremium(guild)).active) return false
    raids.set(guild.id, now + raid.minutes * 60_000)
    const channel = raid.alertChannelId ? guild.channels.cache.get(raid.alertChannelId) : undefined
    if (channel?.isTextBased()) {
      await channel.send({ content: `🚨 **Raid:** ${recent.length} accounts joined in ${raid.seconds} seconds. ${raid.action === 'alert' ? 'Nothing was done to them.' : `New accounts are ${raid.action === 'timeout' ? 'timed out' : `${raid.action}ed`} for the next ${raid.minutes} minutes.`}`, allowedMentions: NO_PINGS }).catch(() => null)
    }
  }
  if ((raids.get(guild.id) ?? 0) < now || raid.action === 'alert') return false
  const reason = 'Automod: raid'
  const run = (p: Promise<unknown>) => p.then(() => true).catch(() => false)
  if (raid.action === 'ban') return run(punish(guild, { type: 'ban', user: member.user, moderator: null, auto: 'automod:raid', reason }))
  if (raid.action === 'kick') return run(punish(guild, { type: 'kick', user: member.user, moderator: null, auto: 'automod:raid', reason }))
  await run(punish(guild, { type: 'mute', user: member.user, moderator: null, auto: 'automod:raid', reason, duration: raid.minutes * 60 }))
  return false
}

/** After Discord's own AutoMod blocked something. */
export async function afterDiscordAutomod(e: AutoModerationActionExecution): Promise<void> {
  // One execution comes for every action of the rule: only look at one of them.
  if (e.action.type !== 1) return
  const { settings } = await modSetup(e.guild.id)
  const d = settings.automod.discord
  if (!settings.enabled || !d.enabled || !(await serverHasPremium(e.guild)).active) return
  const user = await e.guild.client.users.fetch(e.userId).catch(() => null)
  if (!user) return
  const rule = e.autoModerationRule?.name ?? 'a rule'
  await punish(e.guild, {
    type: d.action, user, moderator: null, auto: 'discord', reason: `Discord's AutoMod: ${rule}`,
    evidence: { content: e.content.slice(0, 1500) }, duration: d.action === 'mute' ? d.duration * 60 : null,
  }).catch((err) => console.warn(`Couldn't act after Discord's AutoMod in ${e.guild.name}:`, (err as Error).message))
}
