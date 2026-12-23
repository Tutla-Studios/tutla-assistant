import type { AnySelectMenuInteraction, ButtonInteraction, ChatInputCommandInteraction, Interaction, ModalSubmitInteraction, RepliableInteraction } from 'discord.js'
import { commands, type Command } from '@/bot/commands'
import { CommandCategory, commandMeta } from '@/bot/command-types'
import { logModCommand } from '@/systems/logging/handlers'
import { onFormComponent } from '@/systems/forms/forms'
import { onGiveawayButton } from '@/systems/giveaways/giveaways'
import { onRoleComponent } from '@/systems/roles/roles'
import { onTicketComponent } from '@/systems/tickets/tickets'
import { SettingError } from '@/systems/settings/builder'
import { commandCheck } from '@/bot/helpers/checks'
import { CommandError } from '@/bot/helpers/errors'

/** userId:command → timestamp (ms) when the cooldown ends. */
const cooldowns = new Map<string, number>()

/** Returns true (and replies) if the user is still on cooldown for this command. */
async function onCooldown(interaction: ChatInputCommandInteraction, command: Command): Promise<boolean> {
  if (!command.cooldown) return false
  const key = `${interaction.user.id}:${interaction.commandName}`
  const now = Date.now()
  const until = cooldowns.get(key) ?? 0
  if (until > now) {
    await interaction.reply({
      content: `This command is on cooldown. Try again in ${((until - now) / 1000).toFixed(2)} seconds.`,
      ephemeral: true,
    })
    return true
  }
  cooldowns.set(key, now + command.cooldown * 1000)
  return false
}

/** "subcommand" or "group subcommand", as in Command.subcommands. */
function subcommandPath({ options }: ChatInputCommandInteraction): string | null {
  return [options.getSubcommandGroup(false), options.getSubcommand(false)].filter(Boolean).join(' ') || null
}

/** Commands that got another name. The buttons on older messages still start with the old one. */
const RENAMED: Record<string, string> = { photoshop: 'studio' }

/** Messages set up on the dashboard. Their custom IDs start with one of these instead of a command's name. */
const FEATURES: Record<string, (i: ButtonInteraction | AnySelectMenuInteraction | ModalSubmitInteraction) => Promise<unknown>> = {
  form: onFormComponent,
  ticket: onTicketComponent,
  roles: async (i) => void (i.isModalSubmit() || (await onRoleComponent(i))),
  giveaway: async (i) => void (i.isButton() && (await onGiveawayButton(i))),
}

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
    if (Object.hasOwn(FEATURES, prefix) && interaction.customId.includes(':')) {
      await runSafely(interaction, `${prefix} component`, async () => void (await FEATURES[prefix](interaction)))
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
  if (!interaction.isChatInputCommand()) return

  const command = commands.get(interaction.commandName)
  if (!command) return

  await runSafely(interaction, `/${command.data.name}`, async () => {
    const meta = commandMeta(command, subcommandPath(interaction))
    if (!command.skipChecks && !(await commandCheck(interaction, meta))) return
    if (await onCooldown(interaction, command)) return
    await command.execute(interaction)
    if (command.category === CommandCategory.Server && meta.permissions?.length) {
      void logModCommand(interaction).catch((err) => console.error('Logging a command failed:', err))
    }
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
    const userFacing = err instanceof CommandError || err instanceof SettingError
    if (!userFacing) console.error(`Error executing ${name}:`, err)
    const reply = { content: userFacing ? err.message : 'Oops! Something went wrong.', ephemeral: true }
    if (interaction.replied || interaction.deferred) {
      await interaction.followUp(reply).catch(() => null)
    } else {
      await interaction.reply(reply).catch(() => null)
    }
  }
}
