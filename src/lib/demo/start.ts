/**
 * Starts the demo instead of the bot: a Discord client that never logs in, holding the made-up server
 * of ./data.ts, and sample data for it in the database. The data is made again on every start.
 */
import { Client, ClientUser, GatewayIntentBits, Status } from 'discord.js'
import type { Prisma } from '@/generated/prisma/client'
import { prisma } from '@/lib/database/prisma'
import { cacheDelete } from '@/lib/database/redis'
import { setDiscordClient } from '@/lib/discord/bot'
import { textMessage, embedMessage } from '@/lib/messages/message-spec'
import { DEFAULT_MOD_SETTINGS } from '@/systems/moderation/types'
import { DEFAULT_STAFF_SETTINGS, METRICS } from '@/systems/staff/types'
import type { StaffPermission } from '@/systems/staff/permissions'
import { BOT_ID, BOT_ROLE_ID, CHANNELS, DEMO_ACCOUNTS, GUILD_ID, MEMBERS, PEOPLE, ROLES, STAFF_PEOPLE } from './data'

const json = (v: unknown) => v as Prisma.InputJsonValue
const DAY = 86_400_000

/** The client, with the server in its cache, as if it had connected. */
function demoClient(): Client {
  const client = new Client({ intents: [GatewayIntentBits.Guilds] })
  client.user = new (ClientUser as unknown as new (client: Client, data: unknown) => ClientUser)(client, { id: BOT_ID, username: 'Tutla Assistant', discriminator: '0', avatar: null, bot: true, global_name: null })
  const user = (p: { id: string; username: string; name: string; bot?: boolean }) => ({ id: p.id, username: p.username, global_name: p.name, discriminator: '0', avatar: null, bot: p.bot ?? false })
  const people = [...Object.values(PEOPLE), { id: BOT_ID, username: 'Tutla Assistant', name: 'Tutla Assistant', roles: [BOT_ROLE_ID], joined: '2021-03-15T12:00:00Z', bot: true }]
  ;(client.guilds as unknown as { _add(data: unknown): unknown })._add({
    id: GUILD_ID,
    name: 'Cozy Corner',
    icon: null,
    owner_id: PEOPLE.owner.id,
    member_count: 1284,
    premium_subscription_count: 7,
    premium_tier: 2,
    joined_at: '2021-03-15T12:00:00Z',
    features: [],
    roles: [
      { id: GUILD_ID, name: '@everyone', color: 0, colors: { primary_color: 0, secondary_color: null, tertiary_color: null }, position: 0, permissions: '0', hoist: false, managed: false, mentionable: false },
      { id: BOT_ROLE_ID, name: 'Tutla Assistant', color: 0xcdb17f, colors: { primary_color: 0xcdb17f, secondary_color: null, tertiary_color: null }, position: 30, permissions: (BigInt(1) << BigInt(3)).toString(), hoist: false, managed: true, mentionable: false, tags: { bot_id: BOT_ID } },
      ...Object.values(ROLES).map((r) => ({ ...r, colors: { primary_color: r.color, secondary_color: null, tertiary_color: null }, hoist: false, managed: false, mentionable: false })),
    ],
    channels: Object.values(CHANNELS),
    emojis: [],
    members: people.map((p) => ({ user: user(p), roles: p.roles, joined_at: p.joined, nick: null, deaf: false, mute: false, flags: 0 })),
  } as never)
  // Asking Discord for members, roles or channels answers from the cache: there is no token to ask with.
  const guild = client.guilds.cache.get(GUILD_ID)!
  const unknown = (code: number) => Object.assign(new Error('Unknown in the demo'), { code })
  const fromCache = <T>(cache: Map<string, T>, code: number) => async (options?: unknown) => {
    const id = typeof options === 'string' ? options : (options as { user?: unknown; id?: unknown } | undefined)?.user ?? (options as { id?: unknown } | undefined)?.id
    if (typeof id === 'string') return cache.get(id) ?? Promise.reject(unknown(code))
    return cache
  }
  Object.assign(guild.members, { fetch: fromCache(guild.members.cache, 10007) })
  Object.assign(guild.roles, { fetch: fromCache(guild.roles.cache, 10011) })
  Object.assign(guild.channels, { fetch: fromCache(guild.channels.cache, 10003) })
  Object.assign(client.channels, { fetch: fromCache(client.channels.cache, 10003) })
  // As if it had connected.
  client.ws.status = Status.Ready
  client.readyTimestamp = Date.now()
  return client
}

/** Points for a metric, as the default settings count them. */
const worth = (metric: string) => {
  const p = DEFAULT_STAFF_SETTINGS.points
  if (metric.startsWith('case:')) return p.cases[metric.slice(5) as keyof typeof p.cases] ?? 0
  return ({ messages: p.message, voice: p.voiceMinute, support: p.support, ticketsClaimed: p.ticketClaim, ticketsClosed: p.ticketClose, applications: p.application, giveaways: p.giveaway, tasks: p.task, reviews: p.reviewStar * 4, duty: p.dutyMinute, pardoned: p.pardoned } as Record<string, number>)[metric] ?? 0
}

/** The same numbers every time, so the demo looks the same. */
function random(seed: number) {
  let s = seed
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646
}

async function seed() {
  const g = GUILD_ID
  // Start from nothing for this server.
  await prisma.$transaction([
    prisma.staffStat.deleteMany({ where: { guildId: g } }),
    prisma.staffMember.deleteMany({ where: { guildId: g } }),
    prisma.staffEvent.deleteMany({ where: { guildId: g } }),
    prisma.staffSuggestion.deleteMany({ where: { guildId: g } }),
    prisma.staffTask.deleteMany({ where: { guildId: g } }),
    prisma.staffReview.deleteMany({ where: { guildId: g } }),
    prisma.staffShift.deleteMany({ where: { guildId: g } }),
    prisma.staffRole.deleteMany({ where: { guildId: g } }),
    prisma.staffConfig.deleteMany({ where: { guildId: g } }),
    prisma.modCase.deleteMany({ where: { guildId: g } }),
    prisma.modReport.deleteMany({ where: { guildId: g } }),
    prisma.autoBan.deleteMany({ where: { guildId: g } }),
    prisma.modConfig.deleteMany({ where: { guildId: g } }),
    prisma.commandRule.deleteMany({ where: { guildId: g } }),
    prisma.supportTopic.deleteMany({ where: { guildId: g } }),
    prisma.musicBlock.deleteMany({ where: { guildId: g } }),
    prisma.musicConfig.deleteMany({ where: { guildId: g } }),
    prisma.serverTeamMember.deleteMany({ where: { guildId: g } }),
    prisma.serverPremium.deleteMany({ where: { guildId: g } }),
  ])

  // The accounts you can be, as if they had signed in before.
  for (const a of Object.values(DEMO_ACCOUNTS)) {
    const data = { username: a.username, name: a.name, premiumTier: a.premiumTier, permissionLevel: 0, entitlements: a.premiumTier ? ['assistant_premium'] : [], discordId: a.person.id, discordUsername: a.person.username, syncedAt: new Date() }
    await prisma.tutlaAccount.upsert({ where: { id: a.id }, update: data, create: { id: a.id, ...data } })
  }
  await prisma.serverTeamMember.create({ data: { guildId: g, accountId: DEMO_ACCOUNTS.team.id } })
  await prisma.serverPremium.create({ data: { guildId: g, accountId: DEMO_ACCOUNTS.owner.id, activatedAt: new Date(Date.now() - 40 * DAY) } })

  // The staff ladder: Trial Helper → Helper → Moderator → Senior Moderator, and Helper → Developer.
  const all: StaffPermission[] = ['warn', 'mute', 'kick', 'ban', 'pardon', 'extend', 'editReason', 'viewCases', 'note', 'lock', 'reports', 'mass', 'viewStaff', 'support', 'manageSupport', 'musicBlacklist', 'approvePromotions']
  const roles = [
    { roleId: ROLES.trial.id, rank: 1, permissions: ['warn', 'note', 'support'], parentIds: [], promoteAt: null, keepAt: null, quota: { messages: 50 } },
    { roleId: ROLES.helper.id, rank: 2, permissions: ['warn', 'mute', 'note', 'support'], parentIds: [ROLES.trial.id], promoteAt: 100, keepAt: 40, quota: { points: 60, support: 5 } },
    { roleId: ROLES.mod.id, rank: 3, permissions: ['warn', 'mute', 'kick', 'ban', 'pardon', 'extend', 'note', 'viewCases', 'lock', 'reports', 'support', 'musicBlacklist'], parentIds: [ROLES.helper.id], promoteAt: 300, keepAt: 120, quota: { points: 120, cases: 5 } },
    { roleId: ROLES.senior.id, rank: 4, permissions: all, parentIds: [ROLES.mod.id], promoteAt: 600, keepAt: 250, quota: { points: 200 } },
    { roleId: ROLES.dev.id, rank: 3, permissions: ['note', 'support', 'manageSupport'], parentIds: [ROLES.helper.id], promoteAt: null, keepAt: null, quota: {}, branch: 'Development' },
  ]
  for (const r of roles) await prisma.staffRole.create({ data: { guildId: g, ladder: true, approval: r.rank >= 3, branch: '', ...r, permissions: json(r.permissions), parentIds: json(r.parentIds), quota: json(r.quota) } })

  await prisma.staffConfig.create({
    data: {
      guildId: g,
      settings: json({
        ...DEFAULT_STAFF_SETTINGS,
        enabled: true,
        promotions: { ...DEFAULT_STAFF_SETTINGS.promotions, channelId: CHANNELS.staffChat.id, announceChannelId: CHANNELS.promotions.id },
        quotas: { ...DEFAULT_STAFF_SETTINGS.quotas, enabled: true },
        awards: { ...DEFAULT_STAFF_SETTINGS.awards, enabled: true, channelId: CHANNELS.staffChat.id },
        shifts: { ...DEFAULT_STAFF_SETTINGS.shifts, enabled: true, roleId: ROLES.onDuty.id },
        loa: { ...DEFAULT_STAFF_SETTINGS.loa, roleId: ROLES.away.id },
        logChannelId: CHANNELS.staffLog.id,
        points: { ...DEFAULT_STAFF_SETTINGS.points, channels: [{ channelId: CHANNELS.help.id, points: 3 }], ignoredChannels: [CHANNELS.memes.id] },
      }),
    },
  })

  // 45 days of work. Busier staff do more.
  const rand = random(42)
  const effort = [1.6, 1.3, 0.9, 0.6, 1.0, 0.55, 0.35]
  const metrics = Object.keys(METRICS).filter((m) => !['pardoned', 'case:unmute', 'case:unban', 'case:softban'].includes(m))
  const typical: Record<string, number> = { messages: 25, voice: 30, support: 2, ticketsClaimed: 1, ticketsClosed: 1, applications: 0.3, giveaways: 0.05, tasks: 0.1, reviews: 0.2, duty: 40, 'case:warn': 0.6, 'case:mute': 0.3, 'case:kick': 0.1, 'case:tempban': 0.05, 'case:ban': 0.08, 'case:note': 0.2 }
  const stats: Prisma.StaffStatCreateManyInput[] = []
  const today = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate()))
  for (const [i, p] of STAFF_PEOPLE.entries()) {
    for (let d = 0; d < 45; d++) {
      if (p === PEOPLE.trial && d > 20) continue
      for (const metric of metrics) {
        const count = Math.round((typical[metric] ?? 0) * effort[i] * (0.3 + rand() * 1.4))
        if (count > 0) stats.push({ guildId: g, userId: p.id, day: new Date(today.getTime() - d * DAY), metric, count, points: count * worth(metric) })
      }
    }
  }
  await prisma.staffStat.createMany({ data: stats })

  await prisma.staffMember.createMany({
    data: STAFF_PEOPLE.map((p) => ({
      guildId: g, userId: p.id, since: new Date(p.joined), lastActiveAt: new Date(Date.now() - rand() * 2 * DAY), onboardedAt: new Date(p.joined),
      adminNotes: p === PEOPLE.mod2 ? 'Great with new members. Ask about moving to Senior in January.' : '',
      ...(p === PEOPLE.helper2 ? { loaUntil: new Date(Date.now() + 5 * DAY), loaReason: 'Exams' } : {}),
      ...(p === PEOPLE.trial ? { probationUntil: new Date(Date.now() + 9 * DAY) } : {}),
    })),
  })
  await prisma.staffSuggestion.create({ data: { guildId: g, userId: PEOPLE.helper.id, kind: 'promote', fromRoleId: ROLES.helper.id, toRoleIds: json([ROLES.mod.id]), points: 312, channelId: CHANNELS.staffChat.id } })
  await prisma.staffTask.createMany({
    data: [
      { guildId: g, title: 'Read the new rules draft', description: 'Leave your comments in #staff-chat before Friday.', dueAt: new Date(Date.now() + 3 * DAY), doneBy: json([PEOPLE.senior.id, PEOPLE.mod.id]), createdBy: PEOPLE.owner.id },
      { guildId: g, title: 'Host a game night', roleId: ROLES.mod.id, dueAt: new Date(Date.now() + 10 * DAY), createdBy: PEOPLE.owner.id },
      { guildId: g, title: 'Welcome five new members', userId: PEOPLE.helper.id, createdBy: PEOPLE.senior.id },
    ],
  })
  await prisma.staffReview.createMany({
    data: [
      { guildId: g, userId: PEOPLE.mod.id, reviewerId: PEOPLE.member1.id, source: 'ticket', rating: 5, comment: 'Fixed my roles in a minute!' },
      { guildId: g, userId: PEOPLE.helper.id, reviewerId: PEOPLE.member4.id, source: 'ticket', rating: 4 },
      { guildId: g, userId: PEOPLE.mod2.id, reviewerId: PEOPLE.senior.id, source: 'peer', rating: 5, comment: 'Calm during the raid.' },
    ],
  })
  await prisma.staffShift.create({ data: { guildId: g, userId: PEOPLE.mod.id, start: new Date(Date.now() - 50 * 60_000) } })
  await prisma.staffEvent.createMany({
    data: [
      { guildId: g, userId: PEOPLE.mod2.id, actorId: PEOPLE.owner.id, kind: 'promote', data: json({ from: ROLES.helper.id, to: ROLES.mod.id }), createdAt: new Date(Date.now() - 20 * DAY) },
      { guildId: g, userId: PEOPLE.trial.id, actorId: PEOPLE.senior.id, kind: 'joined', createdAt: new Date(Date.now() - 25 * DAY) },
      { guildId: g, userId: PEOPLE.helper2.id, kind: 'loa', data: json({ reason: 'Exams' }), createdAt: new Date(Date.now() - 2 * DAY) },
    ],
  })

  // Moderation.
  await prisma.modConfig.create({
    data: { guildId: g, settings: json({ ...DEFAULT_MOD_SETTINGS, logChannelId: CHANNELS.modLog.id, muteRoleId: null, protectedRoleIds: [ROLES.admin.id], appeals: { ...DEFAULT_MOD_SETTINGS.appeals, enabled: true, channelId: CHANNELS.appeals.id },
      reports: { ...DEFAULT_MOD_SETTINGS.reports, enabled: true, channelId: CHANNELS.modLog.id, pingRoleId: ROLES.mod.id },
      perType: { ...DEFAULT_MOD_SETTINGS.perType, ban: { ...DEFAULT_MOD_SETTINGS.perType.ban, forceReason: true, review: true, immune: [ROLES.senior.id] } },
      lock: { ...DEFAULT_MOD_SETTINGS.lock, channelIds: [CHANNELS.general.id, CHANNELS.memes.id, CHANNELS.help.id] },
      automod: {
        ...DEFAULT_MOD_SETTINGS.automod,
        spam: { ...DEFAULT_MOD_SETTINGS.automod.spam, enabled: true, steps: [{ times: 3, minutes: 10, actions: { ...DEFAULT_MOD_SETTINGS.automod.spam.actions, mute: 60, report: true } }] },
        invites: { ...DEFAULT_MOD_SETTINGS.automod.invites, enabled: true },
        special: { ...DEFAULT_MOD_SETTINGS.automod.special, enabled: true, channels: [{ channelId: CHANNELS.memes.id, allow: ['images', 'videos'] }] },
        words: { ...DEFAULT_MOD_SETTINGS.automod.words, enabled: true, words: ['badword'], groups: [{ name: 'Slurs', words: ['slur1', 'slur2'], actions: { ...DEFAULT_MOD_SETTINGS.automod.words.actions, ban: true } }] },
      },
    }) },
  })
  const mods = [PEOPLE.senior, PEOPLE.mod, PEOPLE.mod2, PEOPLE.helper]
  const reasons = ['Spamming', 'Being rude to other members', 'Advertising without permission', 'NSFW in #general', 'Ignoring staff', 'Slurs', 'Raid account']
  const types = ['warn', 'warn', 'warn', 'mute', 'warn', 'note', 'kick', 'tempban', 'ban', 'warn', 'mute']
  const cases: Prisma.ModCaseCreateManyInput[] = []
  for (let n = 1; n <= 48; n++) {
    const type = types[Math.floor(rand() * types.length)]
    const who = MEMBERS[Math.floor(rand() * MEMBERS.length)]
    const auto = rand() < 0.2 ? (rand() < 0.5 ? 'automod:spam' : 'rule') : null
    const mod = auto ? null : mods[Math.floor(rand() * mods.length)]
    const createdAt = new Date(Date.now() - (49 - n) * 0.9 * DAY - rand() * DAY)
    const duration = type === 'mute' ? 3600 : type === 'tempban' ? 7 * 86_400 : null
    const expiresAt = duration ? new Date(createdAt.getTime() + duration * 1000) : null
    const status = rand() < 0.1 ? 'pardoned' : expiresAt && expiresAt < new Date() ? 'expired' : type === 'warn' && Date.now() - createdAt.getTime() > 30 * DAY ? 'expired' : 'active'
    cases.push({
      guildId: g, number: n, type, userId: who.id, userName: who.username, moderatorId: mod?.id ?? null, moderatorName: mod?.name ?? 'Tutla Assistant',
      reason: reasons[Math.floor(rand() * reasons.length)], duration, expiresAt, status, auto, createdAt,
      evidence: json(rand() < 0.5 ? { content: 'FREE NITRO click here discord-gift.example', messageUrl: `https://discord.com/channels/${g}/${CHANNELS.general.id}/1` } : {}),
      ...(status === 'pardoned' ? { pardonedBy: PEOPLE.senior.id, pardonReason: 'Was a misunderstanding', pardonedAt: createdAt } : {}),
      ...(n >= 44 ? {
        history: json([
          { channelId: CHANNELS.general.id, content: 'hey anyone want free nitro', at: new Date(createdAt.getTime() - 120_000).toISOString() },
          { channelId: CHANNELS.memes.id, content: 'discord-gift.example/abc', at: new Date(createdAt.getTime() - 60_000).toISOString(), deleted: true },
        ]),
        notes: json([{ byId: PEOPLE.senior.id, byName: 'Juno', text: 'Same person as the account banned last week.', at: createdAt.toISOString() }]),
        proof: 'https://example.com/screenshot.png',
      } : {}),
      ...(n === 46 ? { appealStatus: 'open', appeal: 'I was only sharing a link my friend sent me. I am sorry and it will not happen again.', appealedAt: new Date() } : {}),
    })
  }
  await prisma.modCase.createMany({ data: cases })
  await prisma.modConfig.update({ where: { guildId: g }, data: { nextCase: 49 } })
  await prisma.commandRule.createMany({
    data: [
      { guildId: g, command: 'ban', allowRoles: json([ROLES.senior.id, ROLES.mod.id]), denyChannels: json([CHANNELS.general.id]) },
      { guildId: g, command: 'player', allowChannels: json([CHANNELS.music.id, CHANNELS.memes.id]), cooldown: 5 },
      { guildId: g, command: 'support', deleteInput: 0, deleteOutput: 60 },
    ],
  })
  await prisma.modReport.createMany({
    data: [
      { guildId: g, reporterId: PEOPLE.member1.id, reporterName: PEOPLE.member1.username, userId: PEOPLE.member3.id, userName: PEOPLE.member3.username, reason: 'Sending scam links in DMs', content: 'free nitro here: discord-gift.example', messageUrl: `https://discord.com/channels/${g}/${CHANNELS.general.id}/2` },
      { guildId: g, reporterId: PEOPLE.member4.id, reporterName: PEOPLE.member4.username, userId: PEOPLE.member5.id, userName: PEOPLE.member5.username, reason: 'Keeps yelling in voice' },
      { guildId: g, reporterId: '', reporterName: 'Automod', userId: PEOPLE.member3.id, userName: PEOPLE.member3.username, reason: 'Automod: spam', status: 'accepted', handledBy: PEOPLE.mod.id, handledAt: new Date() },
    ],
  })
  await prisma.autoBan.create({
    data: { guildId: g, enabled: true, action: 'timeout', minAgeDays: 3, noAvatar: true, namePatterns: json(['underscore', 'numbers']), tags: json(['RAID']), unverifiedBots: true, needed: 2, channelId: CHANNELS.modLog.id, dm: 'You were held at the door of ${server.name}. Ask a moderator if this is a mistake.' },
  })

  // Support messages and music.
  await prisma.supportTopic.createMany({
    data: [
      { guildId: g, name: 'rules', aliases: json(['r']), description: 'Where the rules are', message: json(embedMessage({ title: 'Please read the rules', description: '${user.mention}, the rules are in <#' + CHANNELS.rules.id + '>. Breaking them can get you warned.', color: '#cdb17f' })), uses: 41 },
      { guildId: g, name: 'apply', description: 'How to join the staff', message: json(textMessage('Want to help out? Apply with the form in <#' + CHANNELS.help.id + '>, ${user.name}!')), everyone: true, uses: 12 },
      { guildId: g, name: 'appeal', description: 'How to appeal a ban', message: json(textMessage('Press **Appeal** in the message the bot sent you about your case.')), hidden: true, uses: 5 },
    ],
  })
  await prisma.musicConfig.create({ data: { guildId: g, djRoleIds: json([ROLES.dj.id, ROLES.mod.id]), djMode: 'controls', maxPerUser: 10, maxMinutes: 15 } })
  await prisma.musicBlock.createMany({
    data: [
      { guildId: g, kind: 'song', value: 'yt:dQw4w9WgXcQ', label: 'Never Gonna Give You Up · Rick Astley', reason: 'We have all heard it enough', byId: PEOPLE.mod.id },
      { guildId: g, kind: 'word', value: 'earrape', label: 'earrape', reason: 'Too loud', byId: PEOPLE.senior.id },
      { guildId: g, kind: 'user', value: PEOPLE.member5.id, label: PEOPLE.member5.username, reason: 'Kept queueing 10 hour videos', byId: PEOPLE.mod.id },
    ],
  })

  // Old cached answers about this server.
  await cacheDelete(`premium:server:${g}`, ...Object.values(DEMO_ACCOUNTS).map((a) => `staff:team:${g}:${a.person.id}`))
}

export async function startDemo() {
  setDiscordClient(demoClient())
  await seed()
  console.log(`\n  Demo: the bot is off, and the website uses the made-up server "Cozy Corner".\n  Open /demo to choose who you are, then the dashboard.\n`)
}
