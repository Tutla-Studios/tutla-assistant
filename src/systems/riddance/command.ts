/** /game riddance: today's Riddance case, guesses at the killer, and the server's leaderboard. */
import {
  ButtonStyle,
  type AutocompleteInteraction,
  type ButtonInteraction,
  type ChatInputCommandInteraction,
  type SlashCommandSubcommandGroupBuilder,
} from 'discord.js'
import { subcommand } from '@/bot/command'
import { field, infoEmbed, num } from '@/bot/helpers/embeds'
import { CommandError } from '@/bot/helpers/errors'
import { button, linkButton, NO_PINGS, row, rows } from '@/bot/helpers/replies'
import { assertInServer, suggest } from '@/systems/shared/command'
import {
  addDays,
  answerFor,
  answerPublic,
  answerUrl,
  difficulty,
  guess,
  guessesOn,
  leaderboard,
  myGuess,
  RIDDANCE_URL,
  scoreWaiting,
  serverResult,
  todaysCase,
  type RiddanceCase,
} from './riddance'

/** Riddance's terminal amber. */
const AMBER = 0xf2b84b
const MEDALS = ['🥇', '🥈', '🥉']

/** When a case's answer is out, as a Discord timestamp in each reader's own time. */
const answerAt = (date: string) => `<t:${Math.floor(Date.parse(`${addDays(date, 1)}T12:00:00Z`) / 1000)}:R>`

/** "riddance:g:<date>:<suspect id>", one button per suspect. */
const guessId = (date: string, suspectId: string) => `riddance:g:${date}:${suspectId}`

function caseEmbed(c: RiddanceCase, guesses: number, yesterday?: string) {
  const embed = infoEmbed(`Riddance #${c.number}: ${c.title}`)
    .setColor(AMBER)
    .setURL(c.url)
    .setDescription(
      [
        c.summary.length > 1500 ? `${c.summary.slice(0, 1499)}…` : c.summary,
        '',
        `Play it in your browser, then press the suspect you think did it. Everyone here gets one guess, and can change it until the answer is out ${answerAt(c.date)}.`,
        yesterday ? `\n${yesterday}` : '',
      ].join('\n'),
    )
    .addFields(
      field('Suspects', c.suspects.map((s) => `• **${s.name}**${s.occupation ? `, ${s.occupation}` : ''}`).join('\n')),
      field('Difficulty', difficulty(c.dayDifficulty)),
      field('Guesses here', num(guesses)),
    )
    .setImage(`${RIDDANCE_URL}/og/${c.date}.jpg`)
    .setFooter({ text: 'A new murder every day at riddance.tutla.net' })
  return embed
}

function caseComponents(c: RiddanceCase) {
  return [
    ...rows(c.suspects.slice(0, 10).map((s) => button(guessId(c.date, s.id), s.name.slice(0, 80), ButtonStyle.Secondary))),
    row(linkButton(`Play case #${c.number}`, c.url), button(`riddance:lb`, 'Leaderboard')),
  ]
}

/** "Yesterday it was Simon Pell: 3 of 5 here got it." Only once yesterday's answer is out. */
async function yesterdayLine(guildId: string, c: RiddanceCase): Promise<string | undefined> {
  const date = addDays(c.date, -1)
  if (!answerPublic(date)) return undefined
  await scoreWaiting()
  const [a, r] = await Promise.all([answerFor(date), serverResult(guildId, date)])
  if (!a) return undefined
  const here = r.played ? ` ${num(r.solved)} of ${num(r.played)} here got it.` : ''
  return `**Yesterday:** it was ${a.killer.name}.${here} [Hints and the full answer](${answerUrl(date)})`
}

async function leaderboardEmbed(guildId: string, guildName: string) {
  await scoreWaiting()
  const { top, players } = await leaderboard(guildId)
  const lines = top.map(
    (s, i) => `${MEDALS[i] ?? `**${i + 1}.**`} <@${s.userId}>: ${num(s.solved)} solved of ${num(s.played)}${s.streak >= 2 ? `, 🔥 ${s.streak} in a row` : ''}`,
  )
  return infoEmbed(`Riddance detectives in ${guildName}`)
    .setColor(AMBER)
    .setDescription(
      lines.length
        ? lines.join('\n')
        : "Nobody here has a scored guess yet. Guesses are scored once a case's answer is out, the day after it. Start with /game riddance case.",
    )
    .setFooter({ text: `${num(players)} detective${players === 1 ? '' : 's'} · scored at 12:00 UTC the day after each case` })
}

/** /game riddance …: Discord allows a bot 100 slash commands, and Tutla Assistant already has 100. */
export const RIDDANCE_SUBCOMMANDS = {
  'riddance case': { account: false, help: "Shows today's Riddance case with a button for each suspect, so everyone in the server can guess who did it.", example: '/game riddance case' },
  'riddance guess': { account: false, help: "Guess who did it in today's Riddance case. You can change your guess until the answer is out." },
  'riddance leaderboard': { account: false, help: "Who in this server has solved the most Riddance cases. Guesses are scored once a case's answer is out, the day after it." },
} as const

export const riddanceGroup = (g: SlashCommandSubcommandGroupBuilder) =>
  g
    .setName('riddance')
    .setDescription('Riddance, the daily murder mystery, with your server')
    .addSubcommand(subcommand('case', "Show today's case so everyone can guess"))
    .addSubcommand(
      subcommand('guess', "Guess who did it in today's case").addStringOption((o) =>
        o.setName('suspect').setDescription('Who you think did it').setRequired(true).setAutocomplete(true),
      ),
    )
    .addSubcommand(subcommand('leaderboard', "This server's best detectives"))

export async function riddanceAutocomplete(ctx: AutocompleteInteraction) {
  const c = await todaysCase().catch(() => undefined)
  await suggest(ctx, (c?.suspects ?? []).map((s) => ({ name: s.occupation ? `${s.name}, ${s.occupation}` : s.name, value: s.id })))
}

export async function runRiddance(ctx: ChatInputCommandInteraction) {
  assertInServer(ctx)
  const sub = ctx.options.getSubcommand()
  if (sub === 'leaderboard') {
    await ctx.deferReply()
    await ctx.editReply({ embeds: [await leaderboardEmbed(ctx.guildId, ctx.guild.name)], allowedMentions: NO_PINGS })
    return
  }
  if (sub === 'guess') {
    await ctx.deferReply({ ephemeral: true })
    const c = await todaysCase()
    const picked = ctx.options.getString('suspect', true)
    const suspect = c.suspects.find((s) => s.id === picked || s.name.toLowerCase() === picked.trim().toLowerCase())
    if (!suspect) throw new CommandError(`Pick one of today's suspects: ${c.suspects.map((s) => s.name).join(', ')}.`)
    const r = await guess(ctx.guildId, c, { id: ctx.user.id, name: ctx.member.displayName }, suspect)
    await ctx.editReply(guessReply(c, suspect.name, r))
    return
  }
  await ctx.deferReply()
  const c = await todaysCase()
  const [count, yesterday] = await Promise.all([guessesOn(ctx.guildId, c.date), yesterdayLine(ctx.guildId, c).catch(() => undefined)])
  await ctx.editReply({ embeds: [caseEmbed(c, count, yesterday)], components: caseComponents(c), allowedMentions: NO_PINGS })
}

/** Buttons whose custom ID starts with "riddance:". */
export async function riddanceButton(ctx: ButtonInteraction) {
  if (!ctx.inCachedGuild()) throw new CommandError('This only works in servers I have been added to.')
  if (ctx.customId === 'riddance:lb') {
    await ctx.reply({ embeds: [await leaderboardEmbed(ctx.guildId, ctx.guild.name)], ephemeral: true, allowedMentions: NO_PINGS })
    return
  }
  const [, kind, date, suspectId] = ctx.customId.split(':')
  if (kind !== 'g' || !date || !suspectId) return
  await ctx.deferReply({ ephemeral: true })
  // The button's own label is the suspect's name, so an older case's buttons work without refetching it.
  const label = 'label' in ctx.component ? ctx.component.label : null
  const number = Number(/#(\d+)/.exec(ctx.message.embeds[0]?.title ?? '')?.[1] ?? 0)
  const c = { date, number }
  const name = label ?? suspectId
  const before = await myGuess(ctx.guildId, date, ctx.user.id)
  const r = await guess(ctx.guildId, c, { id: ctx.user.id, name: ctx.member.displayName }, { id: suspectId, name })
  await ctx.editReply(guessReply(c, name, r, before?.suspectName))
  // Keep the count on the case message current.
  const embed = ctx.message.embeds[0]
  if (embed && !r.changed && !r.again) {
    const count = await guessesOn(ctx.guildId, date)
    const fields = embed.fields.map((f) => (f.name === 'Guesses here' ? { ...f, value: num(count) } : f))
    await ctx.message.edit({ embeds: [{ ...embed.toJSON(), fields }] }).catch(() => null)
  }
}

function guessReply(c: { date: string; number: number }, name: string, r: { changed: boolean; again: boolean }, was?: string) {
  const lead = r.again ? `You already picked ${name}.` : r.changed ? `Changed your guess${was ? ` from ${was}` : ''} to ${name}.` : `Your guess for case #${c.number}: ${name}.`
  return `${lead} You'll find out ${answerAt(c.date)}, when the answer is out. Nobody else here can see your pick.`
}
