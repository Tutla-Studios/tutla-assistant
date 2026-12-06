// Server only: imports the bot's commands. Client components may only import types from here.
import { ApplicationCommandOptionType as Opt, InteractionContextType } from 'discord.js'
// Must come first: some commands import this module, so it has to start the import cycle.
import { commands } from '@/bot/commands'
import { CommandScope, type Command } from '@/bot/commands/types'
import { commands as tools } from '@/bot/commands/simple/tools'
import { commands as ai } from '@/bot/commands/ai'
import { commands as computing } from '@/bot/commands/computing'
import { commands as economy } from '@/bot/commands/economy'
import { commands as image } from '@/bot/commands/image'
import { commands as info } from '@/bot/commands/info'
import { commands as socialmedia } from '@/bot/commands/socialmedia'
import { commands as troll } from '@/bot/commands/troll'
import { EXPLANATIONS, PERMISSIONS } from './details'

export interface CommandOption {
  name: string
  type: string
  description: string
  required: boolean
  choices: string[]
}

export interface CommandEntry {
  /** Full name without the slash, e.g. "photoshop blur". */
  name: string
  explanation: string
  category: string
  premium: boolean
  staff: boolean
  inServers: boolean
  inDMs: boolean
  permission?: string
  options: CommandOption[]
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

const FALLBACK_CATEGORY = 'Bot'

const CATEGORY = new Map<string, string>()
const groups: [string, readonly (readonly [string, Command])[]][] = [
  ['Tools', tools],
  ['AI', ai],
  ['Computing', computing],
  ['Economy', economy],
  ['Image editing', image],
  ['Info & social', info],
  ['Info & social', socialmedia],
  ['Fun', troll],
]
for (const [label, list] of groups) for (const [name] of list) CATEGORY.set(name, label)
// Folders that mix categories (advanced/, client/) are sorted by command instead.
for (const [name, label] of [
  ['admin', 'Server management'],
  ['create', 'Server management'],
  ['game', 'Games'],
  ['photoshop', 'Image editing'],
  ['player', 'Music'],
  ['leaderboard', 'Economy'],
  ['say', 'Tools'],
  ['dm', 'Tools'],
] as const) CATEGORY.set(name, label)

function toEntries(cmd: Command): CommandEntry[] {
  const json = cmd.data.toJSON() as RawCommand
  const guildOnly =
    cmd.scope === CommandScope.Guild ||
    (cmd.scope === CommandScope.Global && !!json.contexts?.every((c) => c === InteractionContextType.Guild))

  const entry = (path: string[], description: string, options: RawOption[] = []): CommandEntry => {
    const name = path.join(' ')
    return {
      name,
      explanation: EXPLANATIONS[name] ?? description,
      category: CATEGORY.get(json.name) ?? FALLBACK_CATEGORY,
      premium: !!cmd.premium || (path.length > 1 && !!cmd.premiumSubcommands?.includes(path[path.length - 1])),
      staff: json.name === 'panel',
      // Mirrors the contexts set in toBody() in @/bot/commands.
      inServers: cmd.scope !== CommandScope.User,
      inDMs: !guildOnly,
      permission: PERMISSIONS[name],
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

export const getCatalog = (): CommandEntry[] =>
  [...commands.values()]
    .flatMap(toEntries)
    .sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name))
