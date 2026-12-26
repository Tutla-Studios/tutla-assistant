import type { ChatInputCommandInteraction, Interaction, RepliableInteraction } from 'discord.js'
import { commands, type Command } from '@/bot/commands'
import { CommandCategory, commandMeta } from '@/bot/command'
import { logModCommand } from '@/systems/logging/handlers'
import { commandCheck } from '@/bot/helpers/checks'
import { CommandError } from '@/bot/helpers/errors'
import { hidden } from '@/bot/helpers/replies'
import { Cooldowns } from '@/bot/helpers/timing'
import { components } from '@/bot/systems'
import { ruleCooldown, ruleFor, ruleProblem } from '@/systems/moderation/rules'
import { contextMenus } from '@/bot/context-menus'

/** By "<user id>:<command>" */
const cooldowns = new Cooldowns()

/** Returns true (and replies) if the user is still on cooldown for this command. */
async function onCooldown(interaction: ChatInputCommandInteraction, command: Command): Promise<boolean> {
  if (!command.cooldown) return false
  const key = `${interaction.user.id}:${interaction.commandName}`
  const left = cooldowns.left(key)
  if (left) {
    await interaction.reply(hidden(`This command is on cooldown. Try again in ${(left / 1000).toFixed(2)} seconds.`))
    return true
  }
  cooldowns.start(key, command.cooldown * 1000)
  return false
}

/** "subcommand" or "group subcommand", as in Command.subcommands. */
function subcommandPath({ options }: ChatInputCommandInteraction): string | null {
  return [options.getSubcommandGroup(false), options.getSubcommand(false)].filter(Boolean).join(' ') || null
}

/** Commands that got another name. The buttons on older messages still start with the old one. */
const RENAMED: Record<string, string> = { photoshop: 'studio', riddance: 'game' }

export async function execute(interaction: Interaction) {
  if (interaction.isAutocomplete()) {
    // Autocomplete has no error reply: no suggestions is the best that can be shown.
    await commands.get(interaction.commandName)?.autocomplete?.(interaction).catch((err) => {
      console.error(`Autocomplete failed for /${interaction.commandName}:`, err)
    })
    return
  }
  if (interaction.isMessageComponent() || interaction.isModalSubmit()) {
    // "<command name>:…". Anything else belongs to a collector that is still waiting for it.
    const prefix = interaction.customId.split(':')[0]
    if (Object.hasOwn(components, prefix) && interaction.customId.includes(':')) {
      await runSafely(interaction, `${prefix} component`, async () => void (await components[prefix](interaction)))
      return
    }
    const command = interaction.customId.includes(':') ? commands.get(RENAMED[prefix] ?? prefix) : undefined
    const run =
      interaction.isButton() ? command?.button && (() => command.button!(interaction))
      : interaction.isModalSubmit() ? command?.modal && (() => command.modal!(interaction))
      : interaction.isAnySelectMenu() ? command?.select && (() => command.select!(interaction))
      : undefined
    if (command && run) await runSafely(interaction, `/${command.data.name}`, run)
    return
  }
  if (interaction.isContextMenuCommand()) {
    const menu = contextMenus.find((m) => m.data.name === interaction.commandName)
    if (menu) await runSafely(interaction, interaction.commandName, () => menu.execute(interaction))
    return
  }
  if (!interaction.isChatInputCommand()) return

  const command = commands.get(interaction.commandName)
  if (!command) return

  await runSafely(interaction, `/${command.data.name}`, async () => {
    const path = subcommandPath(interaction)
    const meta = commandMeta(command, path)
    const names = [[command.data.name, path].filter(Boolean).join(' ')]
    const rule = interaction.inCachedGuild() ? await ruleFor(interaction.guildId, names) : null
    if (interaction.inCachedGuild() && interaction.channel) {
      const problem = await ruleProblem(interaction.member, interaction.channel, names, 'slash')
      if (problem) throw new CommandError(problem)
    }
    if (!command.skipChecks && !(await commandCheck(interaction, meta))) return
    if (await onCooldown(interaction, command)) return
    if (interaction.inCachedGuild()) {
      const wait = ruleCooldown(rule, interaction.member)
      if (wait) throw new CommandError(`Wait ${Math.ceil(wait / 1000)} more second${Math.ceil(wait / 1000) === 1 ? '' : 's'} before using this again.`)
    }
    if (rule?.ephemeral) onlyForThem(interaction)
    await command.execute(interaction)
    if (rule?.deleteOutput) setTimeout(() => void interaction.deleteReply().catch(() => null), rule.deleteOutput * 1000)
    if (command.category === CommandCategory.Server && meta.permissions?.length) {
      void logModCommand(interaction).catch((err) => console.error('Logging a command failed:', err))
    }
  })
}

/** Every answer of the command only shows to who used it, by a command rule of the server. */
function onlyForThem(interaction: ChatInputCommandInteraction) {
  const hide = <T>(o: T) => (typeof o === 'string' ? { content: o, ephemeral: true } : { ...(o as object), ephemeral: true })
  const reply = interaction.reply.bind(interaction)
  const defer = interaction.deferReply.bind(interaction)
  Object.assign(interaction, {
    reply: (o: Parameters<typeof reply>[0]) => reply(hide(o) as never),
    deferReply: (o?: Parameters<typeof defer>[0]) => defer({ ...(o ?? {}), ephemeral: true } as never),
  })
}

/** Run a handler, and answer with its error if it fails. */
async function runSafely(
  interaction: RepliableInteraction,
  name: string,
  run: () => Promise<void>,
) {
  try {
    await run()
  } catch (err) {
    const userFacing = err instanceof CommandError
    if (!userFacing) console.error(`Error executing ${name}:`, err)
    const reply = { content: userFacing ? err.message : 'Oops! Something went wrong.', ephemeral: true }
    if (interaction.replied || interaction.deferred) {
      await interaction.followUp(reply).catch(() => null)
    } else {
      await interaction.reply(reply).catch(() => null)
    }
  }
}
