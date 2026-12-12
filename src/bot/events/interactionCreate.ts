import type { ButtonInteraction, ChatInputCommandInteraction, Interaction } from 'discord.js'
import { commands, type Command } from '../commands'
import { commandMeta } from '../commands/types'
import { commandCheck } from '../utils/checks'
import { CommandError } from '../utils/http'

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

export async function execute(interaction: Interaction) {
  if (interaction.isAutocomplete()) {
    // Autocomplete has no error reply: no suggestions is the best that can be shown.
    await commands.get(interaction.commandName)?.autocomplete?.(interaction).catch((err) => {
      console.error(`Autocomplete failed for /${interaction.commandName}:`, err)
    })
    return
  }
  if (interaction.isButton()) {
    const command = commands.get(interaction.customId.split(':')[0])
    if (command?.button) await runSafely(interaction, command, () => command.button!(interaction))
    return
  }
  if (!interaction.isChatInputCommand()) return

  const command = commands.get(interaction.commandName)
  if (!command) return

  await runSafely(interaction, command, async () => {
    const meta = commandMeta(command, interaction.options.getSubcommand(false))
    if (!command.skipChecks && !(await commandCheck(interaction, meta))) return
    if (await onCooldown(interaction, command)) return
    await command.execute(interaction)
  })
}

/** Run a handler, and answer with its error if it fails. */
async function runSafely(
  interaction: ChatInputCommandInteraction | ButtonInteraction,
  command: Command,
  run: () => Promise<void>,
) {
  try {
    await run()
  } catch (err) {
    const userFacing = err instanceof CommandError
    if (!userFacing) console.error(`Error executing command /${command.data.name}:`, err)
    const reply = { content: userFacing ? err.message : 'Oops! Something went wrong.', ephemeral: true }
    if (interaction.replied || interaction.deferred) {
      await interaction.followUp(reply).catch(() => null)
    } else {
      await interaction.reply(reply).catch(() => null)
    }
  }
}
