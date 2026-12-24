/** What a command is, and how to make one. */
import {
    InteractionContextType,
    SlashCommandBuilder,
    SlashCommandSubcommandBuilder,
    type AnySelectMenuInteraction,
    type AutocompleteInteraction,
    type ButtonInteraction,
    type ChatInputCommandInteraction,
    type GuildMember,
    type Message,
    type MessageReplyOptions,
    type ModalSubmitInteraction,
    type PermissionsString,
} from 'discord.js'
import type { StaffPermission } from '@/systems/staff/permissions'

export enum CommandScope {
  /** Deployed to DISCORD_GUILD_ID only — instant, good for dev/admin commands. */
  Guild = 'guild',
  /** Deployed to all guilds the bot is in (up to 1h propagation). */
  Global = 'global',
  /** User-installable — works in any DM/server without the bot being present. */
  User = 'user',
  /** Guild-installed + user-installed — usable everywhere. */
  All = 'all',
}

export enum CommandCategory {
  Tools = 'tools',
  Image = 'image',
  AI = 'ai',
  Economy = 'economy',
  Games = 'games',
  Server = 'server',
  Music = 'music',
  Info = 'info',
  Computing = 'computing',
  Fun = 'fun',
  Bot = 'bot',
}

export interface CategoryInfo {
  label: string
  description: string
  /** Icon name, drawn by whatever displays the category (see src/website/shared/icons.tsx). */
  icon: string
}

/** Shown in this order on the website. */
export const CATEGORIES: Record<CommandCategory, CategoryInfo> = {
  [CommandCategory.Tools]: { label: 'Tools', icon: 'wrench', description: 'Weather, translate, timezones, currency conversion, polls, short links and more.' },
  [CommandCategory.Image]: { label: 'Image editing', icon: 'image', description: 'Captions, gradients, colourblind filters, and a full /studio suite.' },
  [CommandCategory.AI]: { label: 'AI', icon: 'spark', description: 'Chat responses, image generation and an AI-text detector.' },
  [CommandCategory.Economy]: { label: 'Economy', icon: 'coin', description: 'Coins, XP, daily rewards, paying and robbing other users, and leaderboards.' },
  [CommandCategory.Games]: { label: 'Games', icon: 'gamepad', description: 'Tic-tac-toe, connect 4, trivia, infinite rock-paper-scissors and InfiniteCraft.' },
  [CommandCategory.Server]: { label: 'Server management', icon: 'shield', description: 'Moderation, levels, giveaways, channels, emojis, and the settings of Tutla Assistant in your server.' },
  [CommandCategory.Music]: { label: 'Music', icon: 'music', description: 'Search for a song or paste a link, and play it in your voice channel, with a queue.' },
  [CommandCategory.Info]: { label: 'Info & social', icon: 'globe', description: 'YouTube, Instagram and Modrinth lookups, word definitions, user and server info.' },
  [CommandCategory.Computing]: { label: 'Computing', icon: 'terminal', description: 'A calculator, code runner, QR codes, GitHub repos, whois and web search.' },
  [CommandCategory.Fun]: { label: 'Fun', icon: 'chat', description: 'Facts, jokes, pickup lines and other nonsense.' },
  [CommandCategory.Bot]: { label: 'Bot', icon: 'bot', description: 'Help, updates, your account and bug reports.' },
}

/** Everything about a command besides its options. On a subcommand, it overrides the command's own. */
export interface CommandMeta {
  /** Longer explanation, for the website. Falls back to the slash command's description. */
  help?: string
  /** Example usage. Commands that have one are featured on the homepage. */
  example?: string
  /**
   * Premium users only (shows 🔮 in /help). `'server'`: only in servers where an administrator
   * activated premium, for anyone there.
   */
  premium?: boolean | 'server'
  /** Needs a connected Tutla account (/connect). Defaults to true for premium commands. */
  account?: boolean
  /** Discord permissions, any one of which lets a member run this. Checked before the command runs. */
  permissions?: readonly PermissionsString[]
  /** Bot staff may run this without having `permissions`. */
  staffBypass?: boolean
  /** Server staff with this permission may run it, besides members with `permissions`. See src/systems/staff. */
  staffPermission?: StaffPermission
}

/** A text command in a server, like `!!warn @user spam`. */
export interface PrefixContext {
  message: Message<true>
  /** Who wrote it. */
  member: GuildMember
  /** The words after the command's name. "Quoted text" is one word. */
  args: string[]
  /** Everything after the command's name, as it was written. */
  rest: string
  /** The message it answers, if it is a reply. Commands use its author as the member to act on. */
  replied: Message<true> | null
  /** The prefix that was used, for usage hints. */
  prefix: string
  reply(content: string | MessageReplyOptions): Promise<Message>
}

/** A text version of a command. Errors from `run` are shown like those of slash commands: throw a CommandError. */
export interface PrefixCommand {
  /** Without the prefix: "warn <member> [reason]". */
  usage: string
  aliases?: readonly string[]
  /** Whose metadata (premium, permissions) applies: a subcommand of the slash command, or the command itself. */
  subcommand?: string
  run(ctx: PrefixContext): Promise<void>
}

export interface Command extends CommandMeta {
  data: { name: string; toJSON(): unknown }
  scope: CommandScope
  category: CommandCategory
  /** Overrides per subcommand, for grouped commands like /studio. In a subcommand group: "group subcommand". */
  subcommands?: Readonly<Record<string, CommandMeta>>
  /** For bot staff only. The command checks the admin level itself; this is for display. */
  staff?: boolean
  /** Skip the per-command checks (bot ban, ToS prompt, +1 XP) — for commands that had no check in the Python bot. */
  skipChecks?: boolean
  /** Per-user cooldown in seconds. */
  cooldown?: number
  execute(interaction: ChatInputCommandInteraction): Promise<void>
  autocomplete?(interaction: AutocompleteInteraction): Promise<void>
  /** Text versions, by name: `!!warn` runs `prefix.warn`. Only in servers. */
  prefix?: Readonly<Record<string, PrefixCommand>>
  /** Handles buttons whose custom ID starts with "<command name>:", even after a restart. */
  button?(interaction: ButtonInteraction): Promise<void>
  /** The same for select menus. */
  select?(interaction: AnySelectMenuInteraction): Promise<void>
  /** The same for modals. */
  modal?(interaction: ModalSubmitInteraction): Promise<void>
}

interface CommandDefinition extends Omit<Command, 'scope' | 'category'> {
  category: keyof typeof CommandCategory
  /** Where it can be used. Everywhere, if left out. */
  scope?: keyof typeof CommandScope
}

/** Make a command. Export it as the default of its file, and add it to the list in ./commands. */
export const defineCommand = ({ category, scope = 'All', ...rest }: CommandDefinition): Command => ({
  ...rest,
  scope: CommandScope[scope],
  category: CommandCategory[category],
})

export const slash = (name: string, description: string) => new SlashCommandBuilder().setName(name).setDescription(description)

/** For commands that only work in servers. */
export const serverSlash = (name: string, description: string) => slash(name, description).setContexts(InteractionContextType.Guild)

interface Named {
  setName(name: string): this
  setDescription(description: string): this
}

interface Limits {
  min?: number
  max?: number
}

/** A number option. */
interface Limited {
  setMinValue(min: number): this
  setMaxValue(max: number): this
}

/** An option that may be left out: `.addStringOption(named('text', 'What to say'))`. Numbers can have limits. */
export function named(name: string, description: string): <T extends Named>(o: T) => T
export function named(name: string, description: string, limits: Limits): <T extends Named & Limited>(o: T) => T
export function named(name: string, description: string, { min, max }: Limits = {}) {
  return <T extends Named & Limited>(o: T): T => {
    o.setName(name).setDescription(description)
    if (min !== undefined) o.setMinValue(min)
    if (max !== undefined) o.setMaxValue(max)
    return o
  }
}

interface Requirable {
  setRequired(required: boolean): this
}

/** An option that has to be given. */
export function required(name: string, description: string): <T extends Named & Requirable>(o: T) => T
export function required(name: string, description: string, limits: Limits): <T extends Named & Requirable & Limited>(o: T) => T
export function required(name: string, description: string, limits: Limits = {}) {
  return <T extends Named & Requirable & Limited>(o: T): T => named(name, description, limits)(o).setRequired(true)
}

export const subcommand = (name: string, description: string) => new SlashCommandSubcommandBuilder().setName(name).setDescription(description)

/** A command's metadata with the subcommand's own applied on top. */
export function commandMeta(command: Command, subcommand?: string | null): CommandMeta {
  const own = subcommand ? command.subcommands?.[subcommand] : undefined
  const premium = own?.premium ?? command.premium ?? false
  return {
    help: own?.help ?? (subcommand ? undefined : command.help),
    example: own?.example ?? (subcommand ? undefined : command.example),
    premium,
    // Server premium belongs to the server, so it needs no account of the user's own.
    account: own?.account ?? command.account ?? premium === true,
    permissions: own?.permissions ?? command.permissions,
    staffBypass: own?.staffBypass ?? command.staffBypass,
    staffPermission: own?.staffPermission ?? command.staffPermission,
  }
}

/** "ManageGuildExpressions" → "Manage Guild Expressions" */
export const permissionLabel = (p: PermissionsString) =>
  ({ ManageGuild: 'Manage Server', ModerateMembers: 'Timeout Members', ManageGuildExpressions: 'Manage Expressions' } as Partial<Record<PermissionsString, string>>)[p] ??
  p.replace(/([a-z])([A-Z])/g, '$1 $2')
