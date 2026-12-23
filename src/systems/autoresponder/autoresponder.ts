/** Answers messages by itself. */
import type { Message } from 'discord.js'
import { getConfig } from '@/systems/shared/config'
import type { AutoResponseConfig, MatchKind } from './types'
import { findPattern } from '@/systems/shared/pattern'
import { buildMessage, channelValues, messageValues, serverValues, userValues } from '@/systems/shared/messages'
import { Cooldowns } from '@/bot/helpers/timing'
import { defineSystem } from '@/systems/shared/system'

/** The most exact match wins. */
const ORDER: readonly MatchKind[] = ['exact', 'starts', 'word', 'regex', 'contains']

/** Where the trigger ends in the text and what it matched, or null. `groups` starts with the whole match. */
export function findTrigger(response: Pick<AutoResponseConfig, 'trigger' | 'match'>, text: string): { end: number; groups: string[] } | null {
  if (response.match === 'regex') return findPattern(response.trigger, text)
  const end = matchEnd(response.trigger, response.match, text)
  return end === -1 ? null : { end, groups: [text.slice(end - response.trigger.length, end)] }
}

/** Where plain text ends in a message, or -1. Ignores case. */
function matchEnd(wanted: string, match: Exclude<MatchKind, 'regex'>, text: string): number {
  const t = text.toLowerCase()
  const trigger = wanted.toLowerCase()
  const letter = (c: string | undefined) => !!c && /[\p{L}\p{N}_]/u.test(c)
  switch (match) {
    case 'exact':
      return t === trigger ? t.length : -1
    case 'starts':
      return t.startsWith(trigger) && !(letter(trigger.at(-1)) && letter(t[trigger.length])) ? trigger.length : -1
    case 'contains':
      return t.includes(trigger) ? t.indexOf(trigger) + trigger.length : -1
    case 'word':
      for (let at = t.indexOf(trigger); at !== -1; at = t.indexOf(trigger, at + 1)) {
        if (!letter(t[at - 1]) && !letter(t[at + trigger.length])) return at + trigger.length
      }
      return -1
  }
}

/** How many milliseconds the regexes of a server may take for one message, so no server can slow the bot down for the others. */
const REGEX_BUDGET = 100

/** "<response id>:<channel id>" to when it may answer again. */
const cooldowns = new Cooldowns()

async function respond(message: Message<true>): Promise<void> {
  const { autoResponses } = await getConfig(message.guildId)
  if (!autoResponses.length) return
  const text = message.content.trim()
  if (!text) return

  let spent = 0
  const found = autoResponses
    .filter((r) => r.enabled && (!r.channelIds.length || r.channelIds.includes(message.channelId) || (message.channel.isThread() && r.channelIds.includes(message.channel.parentId ?? ''))))
    .flatMap((r) => {
      if (r.match === 'regex' && spent > REGEX_BUDGET) return []
      const start = performance.now()
      const hit = findTrigger(r, text)
      spent += performance.now() - start
      return hit ? [{ r, hit }] : []
    })
    .sort((a, b) => ORDER.indexOf(a.r.match) - ORDER.indexOf(b.r.match) || b.r.trigger.length - a.r.trigger.length)[0]
  if (!found) return

  const { r, hit } = found
  const key = `${r.id}:${message.channelId}`
  if (cooldowns.left(key)) return
  // Never more than once a second, or the bot could be made to flood a channel.
  cooldowns.start(key, Math.max(1, r.cooldown) * 1000)

  const args = text.slice(hit.end).trim()
  const words = Object.fromEntries(args.split(/\s+/).slice(0, 9).map((w, i) => [`args.${i + 1}`, w]))
  const groups = Object.fromEntries(hit.groups.slice(1, 10).map((g, i) => [`match.${i + 1}`, g]))
  const built = buildMessage(
    r.message,
    { ...serverValues(message.guild), ...userValues(message.author, message.member), ...messageValues(message), ...channelValues(message.channel), args, ...words, match: hit.groups[0], ...groups },
    { ping: [message.author.id] },
  )
  const reply = r.reply && !r.deleteTrigger
  try {
    await message.channel.send({
      ...built,
      ...(reply ? { reply: { messageReference: message, failIfNotExists: false }, allowedMentions: { ...built.allowedMentions, repliedUser: false } } : {}),
    })
    if (r.deleteTrigger && message.deletable) await message.delete()
  } catch (err) {
    console.warn(`Auto response ${r.id} failed in ${message.guild.name}:`, (err as Error).message)
  }
}

export const autoresponder = defineSystem({
  onMessage: respond,
})
