/** Runs text commands like `!!warn @user spam`. Commands add them with `prefix` in defineCommand. */
import type { Message } from 'discord.js'
import { commands, type Command } from '@/bot/commands'
import { commandMeta, type PrefixCommand, type PrefixContext } from '@/bot/command'
import { adminLevel, hasCommandPermission, isPremium, missingPermission } from '@/bot/helpers/checks'
import { tokenize } from '@/bot/helpers/args'
import { CommandError, DisabledError, PermissionError, UsageError } from '@/bot/helpers/errors'
import { Cooldowns } from '@/bot/helpers/timing'
import { prisma } from '@/lib/database/prisma'
import { getSetting, serverHasPremium } from '@/lib/discord/servers'
import { AdminLevel } from '@/lib/account/admin-levels'
import { premiumUrl, siteUrl } from '@/lib/site/urls'
import { DEFAULT_PREFIX, PREFIX } from '@/systems/settings'
import { ruleCooldown, ruleFor, ruleProblem } from '@/systems/moderation/rules'
import { modSetup } from '@/systems/moderation/cases'

interface Entry {
  command: Command
  prefix: PrefixCommand
  /** Its own name, as in the registry. */
  name: string
}

/** By name and alias, in lower case. */
const registry = new Map<string, Entry>()
for (const command of commands.values()) {
  for (const [name, prefix] of Object.entries(command.prefix ?? {})) {
    for (const key of [name, ...(prefix.aliases ?? [])]) {
      const k = key.toLowerCase()
      if (registry.has(k)) console.warn(`Text command "${k}" is defined twice; /${command.data.name} wins.`)
      registry.set(k, { command, prefix, name })
    }
  }
}

const cooldowns = new Cooldowns()

/** The prefix of a server. */
export async function serverPrefix(guildId: string): Promise<string> {
  const value = await getSetting(guildId, PREFIX)
  return typeof value === 'string' && value ? value : DEFAULT_PREFIX
}

/** A command by one of the names a server gave it in the moderation settings. */
async function serverAlias(guildId: string, name: string): Promise<Entry | undefined> {
  const { settings } = await modSetup(guildId)
  for (const [command, aliases] of Object.entries(settings.aliases)) if (aliases.includes(name)) return registry.get(command)
}

/** Runs the message as a text command if it is one. True when it was. */
export async function runPrefixCommand(message: Message): Promise<boolean> {
  if (!registry.size || !message.inGuild() || message.author.bot || !message.content) return false
  const prefix = await serverPrefix(message.guildId)
  if (!message.content.startsWith(prefix)) return false

  const body = message.content.slice(prefix.length)
  const name = body.match(/^\S+/)?.[0]
  const entry = name && (registry.get(name.toLowerCase()) ?? (await serverAlias(message.guildId, name.toLowerCase())))
  const { settings: mod } = await modSetup(message.guildId)
  if (!entry) {
    if (name && mod.errors.notFound && /^[\p{L}\p{N}_-]{1,32}$/u.test(name)) await message.reply({ content: `There is no command \`${prefix}${name}\`.`, allowedMentions: { repliedUser: false, parse: [] } }).catch(() => null)
    return !!name && mod.errors.notFound
  }
  const rest = body.slice(name.length).trim()
  const names = [entry.name, [entry.command.data.name, entry.prefix.subcommand].filter(Boolean).join(' ')]
  const rule = await ruleFor(message.guildId, names)
  const later = (seconds: number | null | undefined, run: () => Promise<unknown>) => {
    if (seconds === null || seconds === undefined) return
    setTimeout(() => void run().catch(() => null), seconds * 1000)
  }

  const reply = async (content: Parameters<PrefixContext['reply']>[0]) => {
    const sent = await message.reply(typeof content === 'string' ? { content, allowedMentions: { repliedUser: false, parse: [] } } : { allowedMentions: { repliedUser: false, parse: [] }, ...content })
    later(rule?.deleteOutput, () => sent.delete())
    return sent
  }

  try {
    const member = message.member ?? (await message.guild.members.fetch(message.author.id))
    const meta = commandMeta(entry.command, entry.prefix.subcommand)
    const user = await prisma.discordUser.findUnique({ where: { id: message.author.id } })

    if (user?.banned && (await adminLevel(message.author.id)) < AdminLevel.Admin) return true
    const problem = await ruleProblem(member, message.channel, names, 'text')
    if (problem) throw new DisabledError(problem)
    if (!(await hasCommandPermission(message.author.id, member, member.permissions, meta))) throw new PermissionError(missingPermission(meta))
    const wait = ruleCooldown(rule, member)
    if (wait) throw new CommandError(`Wait ${Math.ceil(wait / 1000)} more second${Math.ceil(wait / 1000) === 1 ? '' : 's'} before using this again.`)
    if (meta.premium === 'server' && !(await serverHasPremium(message.guild)).active) {
      throw new CommandError(`🔮 This needs **Tutla Premium** for this server. An administrator with premium can activate it in the dashboard: <${siteUrl()}/dashboard/${message.guildId}?tab=settings>`)
    }
    if (meta.premium === true && !(await isPremium(message.author.id))) throw new CommandError(`🔮 This command needs **Tutla Premium**: <${premiumUrl()}>`)
    // The terms are accepted with a button, which only slash commands can show.
    if (!user?.tosAcceptedAt) throw new CommandError('Run any slash command of Tutla Assistant first, to accept its terms.')

    const key = `${message.author.id}:${entry.command.data.name}`
    if (entry.command.cooldown) {
      const left = cooldowns.left(key)
      if (left) throw new CommandError(`This command is on cooldown. Try again in ${(left / 1000).toFixed(1)} seconds.`)
      cooldowns.start(key, entry.command.cooldown * 1000)
    }

    later(rule?.deleteInput, () => message.delete())
    const replied = message.reference?.messageId ? await message.fetchReference().catch(() => null) : null
    await entry.prefix.run({
      message,
      member,
      args: tokenize(rest),
      rest,
      replied: replied?.inGuild() ? replied : null,
      prefix,
      reply,
    })
  } catch (err) {
    const userFacing = err instanceof CommandError
    if (!userFacing) console.error(`Error executing ${prefix}${name}:`, err)
    // The server may want some errors to be left unanswered.
    const quiet = (err instanceof UsageError && !mod.errors.wrongUsage) || (err instanceof PermissionError && !mod.errors.noPermission) || (err instanceof DisabledError && !mod.errors.disabled)
    if (!quiet) await reply(userFacing ? err.message : 'Oops! Something went wrong.').catch(() => null)
  }
  return true
}

/** The names of all text commands, without their aliases. */
export const textCommands = (): string[] => [...new Set([...registry.values()].map((e) => e.name))].sort()
