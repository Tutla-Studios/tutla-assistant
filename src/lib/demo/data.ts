/**
 * The made-up server of the demo (`npm run dev:demo`): its roles, channels and members, and the Tutla
 * accounts you can be. Nothing here is real, and nothing is sent to Discord.
 */

/** A Discord ID for a moment in time, so "created" dates look right. */
const snowflake = (date: string, n = 0) => ((BigInt(Date.parse(date) - 1_420_070_400_000) << BigInt(22)) + BigInt(n)).toString()

export const GUILD_ID = snowflake('2021-03-14T12:00:00Z')
export const BOT_ID = snowflake('2020-06-01T12:00:00Z', 1)
export const BOT_ROLE_ID = snowflake('2021-03-15T12:00:00Z', 1)

const role = (n: number, name: string, color: number, position: number, permissions = '0') => ({ id: snowflake('2021-03-15T12:00:00Z', 10 + n), name, color, position, permissions })

// Permission bits, as Discord sends them.
const ADMIN = (BigInt(1) << BigInt(3)).toString()
const MOD = ((BigInt(1) << BigInt(1)) | (BigInt(1) << BigInt(2)) | (BigInt(1) << BigInt(13)) | (BigInt(1) << BigInt(40))).toString() // kick, ban, manage messages, moderate members

export const ROLES = {
  owner: role(1, 'Owner', 0xcdb17f, 20, ADMIN),
  admin: role(2, 'Admin', 0xd95757, 19, ADMIN),
  senior: role(3, 'Senior Moderator', 0xb03a3a, 15, MOD),
  mod: role(4, 'Moderator', 0x5b8def, 14, MOD),
  dev: role(5, 'Developer', 0x4caf7d, 13),
  helper: role(6, 'Helper', 0x9fb0a6, 12),
  trial: role(7, 'Trial Helper', 0xb5b07c, 11),
  onDuty: role(8, 'On duty', 0x3fa45b, 10),
  away: role(9, 'On leave', 0x888888, 9),
  muted: role(10, 'Muted', 0x555555, 8),
  dj: role(11, 'DJ', 0xf58fb0, 7),
  level10: role(12, 'Level 10', 0x5865f2, 6),
  member: role(13, 'Member', 0xa89a86, 5),
}

const channel = (n: number, name: string, type: number, parent: string | null = null, position = n) => ({ id: snowflake('2021-03-15T13:00:00Z', 100 + n), name, type, parent_id: parent, position, permission_overwrites: [] })

const INFO = channel(1, 'Information', 4)
const CHAT = channel(2, 'Community', 4)
const STAFF = channel(3, 'Staff', 4)
const VOICE = channel(4, 'Voice', 4)

export const CHANNELS = {
  info: INFO, chat: CHAT, staffCategory: STAFF, voiceCategory: VOICE,
  rules: channel(10, 'rules', 0, INFO.id),
  announcements: channel(11, 'announcements', 5, INFO.id),
  general: channel(20, 'general', 0, CHAT.id),
  memes: channel(21, 'memes', 0, CHAT.id),
  help: channel(22, 'help', 0, CHAT.id),
  staffChat: channel(30, 'staff-chat', 0, STAFF.id),
  modLog: channel(31, 'mod-log', 0, STAFF.id),
  staffLog: channel(32, 'staff-log', 0, STAFF.id),
  appeals: channel(33, 'appeals', 0, STAFF.id),
  promotions: channel(34, 'promotions', 0, STAFF.id),
  lounge: channel(40, 'Lounge', 2, VOICE.id),
  music: channel(41, 'Music', 2, VOICE.id),
}

interface Person { id: string; username: string; name: string; roles: string[]; joined: string; bot?: boolean }
const person = (n: number, username: string, name: string, roles: string[], joined: string): Person => ({ id: snowflake('2019-01-01T00:00:00Z', 1000 + n), username, name, roles, joined })

export const PEOPLE = {
  owner: person(1, 'maple', 'Maple', [ROLES.owner.id, ROLES.member.id], '2021-03-14T12:00:00Z'),
  admin: person(2, 'otto', 'Otto', [ROLES.member.id], '2021-03-20T12:00:00Z'),
  senior: person(3, 'juno', 'Juno', [ROLES.senior.id, ROLES.member.id], '2021-05-02T12:00:00Z'),
  mod: person(4, 'kit', 'Kit', [ROLES.mod.id, ROLES.member.id, ROLES.dj.id], '2022-01-10T12:00:00Z'),
  mod2: person(5, 'wren', 'Wren', [ROLES.mod.id, ROLES.member.id], '2022-08-18T12:00:00Z'),
  dev: person(6, 'fern', 'Fern', [ROLES.dev.id, ROLES.member.id], '2023-02-03T12:00:00Z'),
  helper: person(7, 'sage', 'Sage', [ROLES.helper.id, ROLES.member.id, ROLES.level10.id], '2023-06-21T12:00:00Z'),
  helper2: person(8, 'rowan', 'Rowan', [ROLES.helper.id, ROLES.member.id], '2024-01-12T12:00:00Z'),
  trial: person(9, 'ivy', 'Ivy', [ROLES.trial.id, ROLES.member.id], '2026-11-30T12:00:00Z'),
  member1: person(20, 'pixelpete', 'Pete', [ROLES.member.id, ROLES.level10.id], '2023-09-09T12:00:00Z'),
  member2: person(21, 'moonmoth', 'Moth', [ROLES.member.id], '2024-04-01T12:00:00Z'),
  member3: person(22, 'spammy_mcspam', 'FREE NITRO', [], '2026-12-24T22:00:00Z'),
  member4: person(23, 'quietquinn', 'Quinn', [ROLES.member.id], '2025-02-14T12:00:00Z'),
  member5: person(24, 'loudlarry', 'Larry', [ROLES.member.id, ROLES.muted.id], '2025-07-07T12:00:00Z'),
}

/** The staff, for scores. */
export const STAFF_PEOPLE = [PEOPLE.senior, PEOPLE.mod, PEOPLE.mod2, PEOPLE.dev, PEOPLE.helper, PEOPLE.helper2, PEOPLE.trial]
export const MEMBERS = [PEOPLE.member1, PEOPLE.member2, PEOPLE.member3, PEOPLE.member4, PEOPLE.member5]

/** Who you can be in the demo. Switch at /demo. */
export const DEMO_ACCOUNTS = {
  owner: { id: 'demo-owner', username: 'maple', name: 'Maple (owner)', person: PEOPLE.owner, premiumTier: 2, about: 'Owns the server and has Tutla Pro. Sees and changes everything.' },
  team: { id: 'demo-team', username: 'otto', name: 'Otto (team)', person: PEOPLE.admin, premiumTier: 0, about: 'On the team in the dashboard, without premium.' },
  mod: { id: 'demo-mod', username: 'kit', name: 'Kit (moderator)', person: PEOPLE.mod, premiumTier: 0, about: 'A Moderator: staff pages only, with cases and the music blacklist.' },
  helper: { id: 'demo-helper', username: 'sage', name: 'Sage (helper)', person: PEOPLE.helper, premiumTier: 0, about: 'A Helper: their own progress, tasks and the leaderboard.' },
} as const

export type DemoAs = keyof typeof DEMO_ACCOUNTS
export const DEMO_COOKIE = 'tutla-demo-as'
