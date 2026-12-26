/**
 * Riddance (riddance.tutla.net), the daily murder mystery, played in a server with /game riddance: today's case, one
 * guess at the killer per member, and a server leaderboard. Guesses are scored once the case's answer
 * goes public (noon UTC the day after), so nobody here learns the answer before everyone has played.
 */
import { prisma } from '@/lib/database/prisma'
import { CommandError } from '@/bot/helpers/errors'

export const RIDDANCE_URL = (process.env.RIDDANCE_URL || 'https://riddance.tutla.net').replace(/\/+$/, '')
const UA = 'TutlaAssistant (+https://assistant.tutla.net)'
const TEN_MINUTES = 10 * 60_000
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

export type Suspect = { id: string; name: string; occupation?: string }

/** The spoiler-free part of a case that the bot shows. */
export type RiddanceCase = {
  date: string
  number: number
  title: string
  summary: string
  victim?: string
  /** 1 Monday … 7 Sunday. */
  dayDifficulty: number
  suspects: Suspect[]
  url: string
}

export type Answer = { date: string; number: number; title: string; killer: { id: string; name: string } }

const DAYS: Record<number, string> = { 1: 'Mon ☕', 2: 'Tue 🔎', 3: 'Wed 🔎', 4: 'Thu 🧩', 5: 'Fri 🧩', 6: 'Sat 🩸', 7: 'Sun ☠️' }
export const difficulty = (day: number) => DAYS[day] ?? '?'

export const caseUrl = (date: string) => `${RIDDANCE_URL}/case/${date}?utm_source=discord&utm_medium=bot&utm_campaign=riddance_command`
export const answerUrl = (date: string) => `${RIDDANCE_URL}/case/${date}/solution`

export const utcToday = (now = new Date()) => now.toISOString().slice(0, 10)
export const addDays = (date: string, n: number) => new Date(Date.parse(`${date}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)

/** As on the site: a case's answer is public from noon UTC the day after. */
export function answerPublic(date: string, now = new Date()): boolean {
  return now.getTime() >= Date.parse(`${addDays(date, 1)}T12:00:00Z`)
}

type RawCase = {
  date: string
  number: number
  brief: { title: string; summary: string; victimId?: string }
  dayDifficulty: number
  suspects: { personId: string }[]
  people: { id: string; name: string; occupation?: string }[]
}

/** Only what the bot shows. The suspects go in name order, so their order says nothing. */
export function toCase(raw: RawCase): RiddanceCase {
  const person = (id: string) => raw.people.find((p) => p.id === id)
  return {
    date: raw.date,
    number: raw.number,
    title: raw.brief.title,
    summary: raw.brief.summary,
    victim: raw.brief.victimId ? person(raw.brief.victimId)?.name : undefined,
    dayDifficulty: raw.dayDifficulty,
    suspects: raw.suspects
      .map((s) => person(s.personId))
      .filter((p): p is NonNullable<typeof p> => !!p)
      .map((p) => ({ id: p.id, name: p.name, occupation: p.occupation }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    url: caseUrl(raw.date),
  }
}

let today: { at: number; key: string; value: RiddanceCase } | undefined
const answers = new Map<string, Answer>()

async function get(path: string): Promise<Response> {
  try {
    return await fetch(`${RIDDANCE_URL}${path}`, { headers: { 'user-agent': UA, accept: 'application/json' }, signal: AbortSignal.timeout(10_000) })
  } catch {
    throw new CommandError("Riddance didn't answer. Try again in a minute.")
  }
}

/** Today's case, by the UTC date (the one everyone in a server shares). Kept for ten minutes. */
export async function todaysCase(now = new Date()): Promise<RiddanceCase> {
  const key = utcToday(now)
  if (today && today.key === key && now.getTime() - today.at < TEN_MINUTES) return today.value
  const res = await get(`/api/case/today?local=${key}`)
  if (res.status === 404) throw new CommandError('There is no Riddance case today yet. Try again later.')
  if (!res.ok) throw new CommandError(`Riddance had a problem (HTTP ${res.status}). Try again in a minute.`)
  const value = toCase((await res.json()) as RawCase)
  today = { at: now.getTime(), key, value }
  return value
}

/** Who did it, once the answer is public; undefined before that. Kept for good once known. */
export async function answerFor(date: string): Promise<Answer | undefined> {
  if (!ISO_DATE.test(date)) return undefined
  const known = answers.get(date)
  if (known) return known
  const res = await get(`/api/answer/${date}`)
  if (!res.ok) return undefined
  const a = (await res.json()) as Answer
  if (!a?.killer?.id) return undefined
  answers.set(date, a)
  return a
}

// ── guesses ──────────────────────────────────────────────────────────────────

/** A member's guess for a case. They may change it until the answer is out. */
export async function guess(guildId: string, c: { date: string; number: number }, user: { id: string; name: string }, suspect: Suspect, now = new Date()) {
  if (answerPublic(c.date, now)) throw new CommandError(`Case #${c.number} is closed: its answer is out. Try today's case with /game riddance case.`)
  const key = { guildId_date_userId: { guildId, date: c.date, userId: user.id } }
  const before = await prisma.riddanceGuess.findUnique({ where: key })
  await prisma.riddanceGuess.upsert({
    where: key,
    create: { guildId, date: c.date, userId: user.id, userName: user.name.slice(0, 100), suspectId: suspect.id, suspectName: suspect.name.slice(0, 100) },
    update: { userName: user.name.slice(0, 100), suspectId: suspect.id, suspectName: suspect.name.slice(0, 100) },
  })
  return { changed: !!before && before.suspectId !== suspect.id, again: !!before && before.suspectId === suspect.id }
}

export const guessesOn = (guildId: string, date: string) => prisma.riddanceGuess.count({ where: { guildId, date } })

export const myGuess = (guildId: string, date: string, userId: string) =>
  prisma.riddanceGuess.findUnique({ where: { guildId_date_userId: { guildId, date, userId } } })

/**
 * Scores every guess still waiting whose case's answer is now out, in every server at once.
 * Run before anything shows scores. Cases older than 60 days are left alone.
 */
export async function scoreWaiting(now = new Date()): Promise<void> {
  const open = await prisma.riddanceGuess.findMany({
    where: { correct: null, date: { gte: addDays(utcToday(now), -60) } },
    distinct: ['date'],
    select: { date: true },
  })
  for (const { date } of open) {
    if (!answerPublic(date, now)) continue
    const a = await answerFor(date)
    if (!a) continue
    await prisma.$transaction([
      prisma.riddanceGuess.updateMany({ where: { date, correct: null, suspectId: a.killer.id }, data: { correct: true } }),
      prisma.riddanceGuess.updateMany({ where: { date, correct: null }, data: { correct: false } }),
    ])
  }
}

/** How a server did on one case. */
export async function serverResult(guildId: string, date: string) {
  const [played, solved] = await Promise.all([
    prisma.riddanceGuess.count({ where: { guildId, date, correct: { not: null } } }),
    prisma.riddanceGuess.count({ where: { guildId, date, correct: true } }),
  ])
  return { played, solved }
}

export type Standing = { userId: string; userName: string; solved: number; played: number; streak: number }

/** A member's run of correct guesses on their most recent scored cases. */
function streakOf(results: { correct: boolean | null }[]): number {
  let n = 0
  for (const r of results) {
    if (r.correct !== true) break
    n++
  }
  return n
}

/** The server's detectives: most cases solved, then fewest tries, then the longest run. */
export async function leaderboard(guildId: string, limit = 10): Promise<{ top: Standing[]; players: number }> {
  const rows = await prisma.riddanceGuess.findMany({
    where: { guildId, correct: { not: null } },
    orderBy: { date: 'desc' },
    select: { userId: true, userName: true, correct: true },
    take: 20_000,
  })
  const by = new Map<string, { userName: string; results: { correct: boolean | null }[] }>()
  for (const r of rows) {
    const e = by.get(r.userId) ?? { userName: r.userName, results: [] }
    e.results.push(r)
    by.set(r.userId, e)
  }
  const all: Standing[] = [...by.entries()].map(([userId, e]) => ({
    userId,
    userName: e.userName,
    solved: e.results.filter((r) => r.correct).length,
    played: e.results.length,
    streak: streakOf(e.results),
  }))
  all.sort((a, b) => b.solved - a.solved || a.played - b.played || b.streak - a.streak || a.userName.localeCompare(b.userName))
  return { top: all.slice(0, limit), players: all.length }
}
