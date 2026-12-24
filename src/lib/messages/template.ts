/**
 * Variables in custom messages, written like in JavaScript: "Hi ${user.name}!".
 * Nothing is ever evaluated: a variable can only be looked up, changed to upper or lower case, and
 * given something to use when it is empty (`${user.nickname || "friend"}`).
 *
 * Also runs in the browser, so this file can't import discord.js.
 */

export interface Variable {
  name: string
  description: string
  /** Used in the dashboard's preview. */
  sample: string
}

const SERVER: Variable[] = [
  { name: 'server.name', description: 'Name of the server', sample: 'Tutla HQ' },
  { name: 'server.id', description: 'ID of the server', sample: '100000000000000001' },
  { name: 'server.memberCount', description: 'Number of members', sample: '1,024' },
  { name: 'server.icon', description: "Link to the server's icon, for image fields", sample: 'https://cdn.discordapp.com/embed/avatars/1.png' },
  { name: 'server.boosts', description: 'Number of boosts', sample: '7' },
  { name: 'server.owner', description: "Mention of the server's owner", sample: '@owner' },
  { name: 'date', description: "Today's date (UTC)", sample: '12 December 2026' },
  { name: 'time', description: 'The time (UTC)', sample: '14:30' },
  { name: 'timestamp', description: "Date and time in each reader's own timezone", sample: '12 December 2026 14:30' },
]

const user = (who: string): Variable[] => [
  { name: 'user.mention', description: `Mention of ${who}`, sample: '@alice' },
  { name: 'user.name', description: `Display name of ${who}`, sample: 'Alice' },
  { name: 'user.username', description: `Username of ${who}`, sample: 'alice' },
  { name: 'user.nickname', description: `Nickname of ${who} in the server. Empty when there is none`, sample: 'Ali' },
  { name: 'user.id', description: `User ID of ${who}`, sample: '200000000000000001' },
  { name: 'user.avatar', description: `Link to the avatar of ${who}, for image fields`, sample: 'https://cdn.discordapp.com/embed/avatars/0.png' },
  { name: 'user.createdAt', description: 'When their account was made', sample: '3 March 2019' },
  { name: 'user.accountAge', description: 'How long ago their account was made', sample: '7 years ago' },
  { name: 'user.joinedAt', description: 'When they joined the server', sample: '12 December 2026' },
  { name: 'user.roles', description: 'Their roles', sample: '@Member, @Artist' },
]

const CHANNEL: Variable[] = [
  { name: 'channel.mention', description: 'Link to the channel', sample: '#general' },
  { name: 'channel.name', description: 'Name of the channel', sample: 'general' },
  { name: 'channel.id', description: 'ID of the channel', sample: '300000000000000001' },
]

const MESSAGE: Variable[] = [
  { name: 'message.content', description: 'What the message says', sample: 'Look at this sunset' },
  { name: 'message.link', description: 'Link to the message', sample: 'https://discord.com/channels/1/2/3' },
  { name: 'message.id', description: 'ID of the message', sample: '400000000000000001' },
  { name: 'message.image', description: 'Link to the first picture in the message, for image fields', sample: 'https://cdn.discordapp.com/embed/avatars/2.png' },
]

const STAR: Variable[] = [
  { name: 'emoji', description: 'The reaction of the starboard', sample: '⭐' },
  { name: 'count', description: 'How many of that reaction the message has', sample: '12' },
  { name: 'threshold', description: 'How many it needed', sample: '5' },
]

const STAFF_RANK: Variable[] = [
  { name: 'rank', description: 'The new rank', sample: 'Moderator' },
  { name: 'oldRank', description: 'The rank before. Empty when there was none', sample: 'Helper' },
  { name: 'points', description: 'Their score in the scoring window', sample: '312' },
  { name: 'needed', description: 'Points the rank needs', sample: '300' },
]

const CASE: Variable[] = [
  { name: 'case.number', description: 'Number of the case', sample: '42' },
  { name: 'case.type', description: 'What was done, like Warning or Ban', sample: 'Warning' },
  { name: 'case.reason', description: 'The reason', sample: 'Spamming in #general' },
  { name: 'case.duration', description: 'How long it lasts. Empty when it is forever', sample: '1 day' },
  { name: 'case.expires', description: 'When it ends, in the reader\'s timezone. Empty when it is forever', sample: 'tomorrow at 14:30' },
  { name: 'case.warnings', description: 'How many active warnings they have', sample: '2' },
  { name: 'moderator', description: 'Who did it', sample: 'Moderator Max' },
  { name: 'appeal', description: 'How to appeal, when appeals are on. Empty otherwise', sample: 'Press the button below to appeal.' },
]

/** Which variables work where. */
export const CONTEXTS = {
  welcome: [...user('the new member'), ...CHANNEL, ...SERVER],
  leave: [...user('the member who left'), ...CHANNEL, ...SERVER],
  autoresponder: [
    ...user('whoever wrote the message'), ...MESSAGE,
    { name: 'args', description: 'Everything after the trigger', sample: 'the rest of the text' },
    { name: 'args.1', description: 'The first word after the trigger (also args.2 up to args.9)', sample: 'the' },
    { name: 'match', description: 'The text that set it off', sample: 'hello' },
    { name: 'match.1', description: 'Regex: the first group in ( ) (also match.2 up to match.9)', sample: 'group 1' },
    ...CHANNEL, ...SERVER,
  ],
  starLog: [...user('whoever wrote the message'), ...MESSAGE, ...STAR, ...CHANNEL, ...SERVER],
  starEntry: [{ name: 'rank', description: 'Place on the board', sample: '1' }, ...user('whoever wrote the message'), ...MESSAGE, ...STAR, ...CHANNEL, ...SERVER],
  starBoard: [{ name: 'entries', description: 'The list of top messages', sample: '**#1** ⭐ 12 …' }, ...STAR.filter((v) => v.name !== 'count'), ...CHANNEL, ...SERVER],
  embed: [...user('whoever sends it'), ...CHANNEL, ...SERVER],
  autoDelete: [...user('whoever wrote the message'), { name: 'rule', description: 'Name of the rule', sample: 'No swearing' }, ...CHANNEL, ...SERVER],
  /** Messages that aren't about anyone: auto messages, and the ones with buttons for roles, forms and tickets. */
  panel: [...CHANNEL, ...SERVER],
  ticket: [
    ...user('whoever opened the ticket'),
    { name: 'ticket.type', description: 'What they chose to open it', sample: 'Support' },
    { name: 'ticket.reason', description: 'What they say it is about, if that is asked', sample: 'I can\'t see a channel' },
    ...CHANNEL, ...SERVER,
  ],
  formResult: [
    ...user('whoever filled in the form'),
    { name: 'form.name', description: 'Name of the form', sample: 'Staff application' },
    { name: 'reason', description: 'The reason that was given. Empty when there is none', sample: 'Great answers' },
    { name: 'reviewer', description: 'Who accepted or rejected it', sample: 'Owner' },
    ...SERVER,
  ],
  levelUp: [
    ...user('whoever levelled up'),
    { name: 'level', description: 'The new level', sample: '5' },
    { name: 'xp', description: 'All their XP', sample: '1,155' },
    { name: 'rank', description: 'Their place in the server', sample: '3' },
    { name: 'role', description: 'The role they got for it. Empty when there is none', sample: '@Regular' },
    ...CHANNEL, ...SERVER,
  ],
  staffRank: [...user('the staff member'), ...STAFF_RANK, ...SERVER],
  staffQuota: [
    ...user('the staff member'),
    { name: 'daysLeft', description: 'Days until the period ends', sample: '2' },
    { name: 'period', description: '"week" or "month"', sample: 'week' },
    { name: 'missing', description: 'What they still have to do', sample: '3 cases, 2 support messages' },
    { name: 'points', description: 'Their points this period', sample: '48' },
    ...SERVER,
  ],
  staffAward: [
    ...user('the winner'),
    { name: 'period', description: '"week" or "month"', sample: 'week' },
    { name: 'points', description: 'Their points in it', sample: '512' },
    ...SERVER,
  ],
  staffWelcome: [...user('the new staff member'), { name: 'rank', description: 'Their staff role', sample: 'Helper' }, ...SERVER],
  modCase: [...user('the member it is about'), ...CASE, ...SERVER],
  support: [
    ...user('who it is for: the member mentioned, or else whoever asked'),
    { name: 'author.mention', description: 'Mention of whoever sent it', sample: '@helper' },
    { name: 'author.name', description: 'Name of whoever sent it', sample: 'Helper Hana' },
    { name: 'topic', description: 'Name of the support message', sample: 'rules' },
    ...CHANNEL, ...SERVER,
  ],
} satisfies Record<string, Variable[]>

export type TemplateContext = keyof typeof CONTEXTS

const PLACEHOLDER = /\$\{([^{}]*)\}/g
const INSIDE = /^\s*([a-zA-Z][\w.]*?)(?:\.(toUpperCase|toLowerCase)\(\))?\s*(?:(?:\|\||\?\?)\s*(?:"([^"]*)"|'([^']*)'|`([^`]*)`)\s*)?$/

const known = (name: string, context: TemplateContext) =>
  CONTEXTS[context].some((v) => v.name === name) || (context === 'autoresponder' && /^(args|match)\.[1-9]$/.test(name))

/** What is wrong with a template, or null. */
export function templateError(text: string, context: TemplateContext): string | null {
  for (const [whole, inside] of text.matchAll(PLACEHOLDER)) {
    const match = inside.match(INSIDE)
    if (!match) return `${whole} can't be read. Write a variable like \${user.name}, or \${user.name || "friend"}.`
    if (!known(match[1], context)) return `There's no variable called \${${match[1]}} here.`
  }
  return null
}

export type Values = Readonly<Record<string, string>>

/** Fill in the variables. Unknown ones are left as they are. */
export function render(text: string, values: Values): string {
  return text.replace(PLACEHOLDER, (whole, inside: string) => {
    const match = inside.match(INSIDE)
    if (!match) return whole
    const [, name, change, a, b, c] = match
    if (!Object.hasOwn(values, name) && !/^(args|match)\.\d$/.test(name)) return whole
    const value = (Object.hasOwn(values, name) && values[name]) || (a ?? b ?? c ?? '')
    return change === 'toUpperCase' ? value.toUpperCase() : change === 'toLowerCase' ? value.toLowerCase() : value
  })
}

export const sampleValues = (context: TemplateContext): Values => Object.fromEntries(CONTEXTS[context].map((v) => [v.name, v.sample]))
