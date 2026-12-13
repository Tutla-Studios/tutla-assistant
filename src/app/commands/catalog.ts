// Server only: imports the bot's commands. Client components may only import types from here.
// Everything here comes from the command registry. Change the command to change the website.
import { ApplicationCommandOptionType as Opt, InteractionContextType } from 'discord.js'
// Must come first: some commands import this module, so it has to start the import cycle.
import { commands } from '@/bot/commands'
import { CATEGORIES, CommandScope, commandMeta, permissionLabel, type Command, type CommandCategory } from '@/bot/commands/types'

export interface CommandOption {
  name: string
  type: string
  description: string
  required: boolean
  choices: string[]
}

export interface CommandEntry {
  /** Full name without the slash, e.g. "studio effect blur". */
  name: string
  explanation: string
  /** Set on the commands featured on the homepage. */
  example?: string
  category: string
  premium: boolean
  /** Needs a connected Tutla account. */
  account: boolean
  staff: boolean
  /** Works outside servers too. Every command works in servers. */
  inDMs: boolean
  permission?: string
  options: CommandOption[]
}

export interface CategoryEntry {
  label: string
  description: string
  icon: string
  count: number
}

interface RawOption {
  type: number
  name: string
  description: string
  required?: boolean
  choices?: { name: string }[]
  options?: RawOption[]
}

interface RawCommand {
  name: string
  description: string
  contexts?: number[]
  options?: RawOption[]
}

const TYPE_LABELS: Partial<Record<number, string>> = {
  [Opt.String]: 'text',
  [Opt.Integer]: 'number',
  [Opt.Number]: 'number',
  [Opt.Boolean]: 'true/false',
  [Opt.User]: 'user',
  [Opt.Channel]: 'channel',
  [Opt.Role]: 'role',
  [Opt.Mentionable]: 'user or role',
  [Opt.Attachment]: 'file',
}

function toEntries(cmd: Command): CommandEntry[] {
  const json = cmd.data.toJSON() as RawCommand
  const guildOnly =
    cmd.scope === CommandScope.Guild ||
    (cmd.scope === CommandScope.Global && !!json.contexts?.every((c) => c === InteractionContextType.Guild))

  const entry = (path: string[], description: string, options: RawOption[] = []): CommandEntry => {
    const meta = commandMeta(cmd, path.slice(1).join(' ') || null)
    return {
      name: path.join(' '),
      explanation: meta.help ?? description,
      example: meta.example,
      category: CATEGORIES[cmd.category].label,
      premium: !!meta.premium,
      account: !!meta.account,
      staff: !!cmd.staff,
      inDMs: !guildOnly,
      permission: meta.permissions?.map(permissionLabel).join(' or '),
      options: options.map((o) => ({
        name: o.name,
        type: TYPE_LABELS[o.type] ?? 'value',
        description: o.description,
        required: !!o.required,
        choices: o.choices?.map((c) => c.name) ?? [],
      })),
    }
  }

  const walk = (path: string[], node: { description: string; options?: RawOption[] }): CommandEntry[] => {
    const subs = (node.options ?? []).filter((o) => o.type === Opt.Subcommand || o.type === Opt.SubcommandGroup)
    if (subs.length === 0) return [entry(path, node.description, node.options)]
    return subs.flatMap((s) => walk([...path, s.name], s))
  }
  return walk([json.name], json)
}

/** Every command, in the order of the categories. */
export function getCatalog(): CommandEntry[] {
  const order = Object.values(CATEGORIES).map((c) => c.label)
  return [...commands.values()]
    .flatMap(toEntries)
    .sort((a, b) => order.indexOf(a.category) - order.indexOf(b.category) || a.name.localeCompare(b.name))
}

/** The categories that have commands, for the homepage. */
export function getCategories(catalog = getCatalog()): CategoryEntry[] {
  return (Object.keys(CATEGORIES) as CommandCategory[])
    .map((key) => ({ ...CATEGORIES[key], count: catalog.filter((c) => c.category === CATEGORIES[key].label).length }))
    .filter((c) => c.count > 0)
}

/** A command with all its subcommands, as it has a page on the website. */
export interface CommandPage {
  name: string
  description: string
  category: string
  premium: boolean
  entries: CommandEntry[]
  /** Whether search engines should have it. The fun ones say little, and some names would give the whole site a bad one. */
  index: boolean
}

const UNLISTED: string[] = [CATEGORIES.fun.label, CATEGORIES.bot.label]

/** Every command that has a page. Those of the bot's staff don't. */
export function getCommandPages(catalog = getCatalog()): CommandPage[] {
  const pages = new Map<string, CommandPage>()
  for (const entry of catalog) {
    if (entry.staff) continue
    const name = entry.name.split(' ')[0]
    const page = pages.get(name)
    if (page) {
      page.entries.push(entry)
      continue
    }
    const command = commands.get(name)!
    pages.set(name, {
      name, category: entry.category, premium: false, entries: [entry], index: !UNLISTED.includes(entry.category),
      description: command.help ?? (command.data.toJSON() as RawCommand).description,
    })
  }
  for (const page of pages.values()) page.premium = page.entries.every((e) => e.premium)
  return [...pages.values()]
}
