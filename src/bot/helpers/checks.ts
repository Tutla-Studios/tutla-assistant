import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ComponentType,
  type RepliableInteraction,
} from 'discord.js'
import { prisma } from '@/lib/database/prisma'
import { AdminLevel } from '@/lib/account/admin-levels'
import { AccountUnavailableError, accountForDiscord, type LinkedAccount } from '@/lib/account/account'
import { permissionLabel, type CommandMeta } from '@/bot/command-types'
import { accountHasPremium } from '@/lib/account/premium'
import { premiumUrl, siteUrl } from '@/lib/site/urls'
import { CommandError } from './errors'

export const TOS_URL = 'https://tutla.net/legal'

/** The user's connected Tutla account, or null. Tells the user to try again when it can't be known. */
async function linkedAccount(userId: string): Promise<LinkedAccount | null> {
  try {
    return await accountForDiscord(userId)
  } catch (err) {
    if (!(err instanceof AccountUnavailableError)) throw err
    throw new CommandError("Couldn't check your Tutla account right now. Try again in a minute.")
  }
}

/** The permission level of their connected Tutla account. 0 without one. */
export const adminLevel = async (userId: string): Promise<number> => (await linkedAccount(userId))?.permissionLevel ?? AdminLevel.User

/**
 * True if the user has premium: their connected Tutla account has a Tutla plan or Tutla Assistant
 * Premium, they were given it by staff, or they are staff themselves.
 */
export async function isPremium(userId: string): Promise<boolean> {
  const user = await prisma.discordUser.findUnique({ where: { id: userId }, select: { premium: true } })
  if (user?.premium) return true
  const account = await linkedAccount(userId)
  return !!account && accountHasPremium(account)
}

/** Ask the user to accept the Terms of Service. Resolves true once accepted. */
async function promptTerms(interaction: RepliableInteraction): Promise<boolean> {
  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder().setCustomId('tos_accept').setLabel('Accept').setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId('tos_decline').setLabel('Decline').setStyle(ButtonStyle.Danger),
  )
  await interaction.reply({
    content: `Do you accept the [Tutla terms and conditions](<${TOS_URL}>)?`,
    components: [row],
    ephemeral: true,
  })
  const message = await interaction.fetchReply()
  const click = await message
    .awaitMessageComponent({ componentType: ComponentType.Button, filter: (i) => i.user.id === interaction.user.id, time: 120_000 })
    .catch(() => null)

  if (!click) {
    await interaction.editReply({ content: 'No response received.', components: [] }).catch(() => null)
    return false
  }
  if (click.customId === 'tos_decline') {
    await click.update({ content: 'You declined the terms, you cannot proceed.', components: [] })
    return false
  }

  await prisma.discordUser.upsert({
    where: { id: interaction.user.id },
    update: { tosAcceptedAt: new Date() },
    create: { id: interaction.user.id, tosAcceptedAt: new Date(), xp: 1 },
  })
  await click.update({
    content: 'You have accepted the terms and conditions. You may now execute your command. Have fun with the bot!',
    components: [],
  })
  return true
}

/** A button that opens this website's /connect page. */
export function buildConnectRow(discordId: string) {
  return new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder().setLabel('Connect Tutla account').setStyle(ButtonStyle.Link).setURL(`${siteUrl()}/connect?discord=${discordId}`),
  )
}

/** True if the user has connected a Tutla account. Otherwise asks them to, and returns false. */
async function accountCheck(interaction: RepliableInteraction): Promise<boolean> {
  if (await linkedAccount(interaction.user.id)) return true
  await interaction.reply({
    content: 'This command needs a Tutla account. Connect yours, then run the command again.',
    components: [buildConnectRow(interaction.user.id)],
    ephemeral: true,
  })
  return false
}

/** True if the user has premium. Otherwise tells them how to get it, and returns false. */
export async function premiumCheck(interaction: RepliableInteraction): Promise<boolean> {
  const userId = interaction.user.id
  if (await isPremium(userId)) return true
  const connected = await linkedAccount(userId)
  const row = connected ? new ActionRowBuilder<ButtonBuilder>() : buildConnectRow(userId)
  row.addComponents(new ButtonBuilder().setLabel('Get Tutla Premium').setStyle(ButtonStyle.Link).setURL(premiumUrl()))
  await interaction.reply({
    content: connected
      ? '🔮 This command needs **Tutla Premium**.'
      : '🔮 This command needs **Tutla Premium**. If you already have it, connect your Tutla account.',
    components: [row],
    ephemeral: true,
  })
  return false
}

/** Server permissions from the command registry: any one of them is enough. */
async function permissionCheck(interaction: RepliableInteraction, meta: CommandMeta): Promise<boolean> {
  if (!meta.permissions?.length) return true
  if (meta.permissions.some((p) => interaction.memberPermissions?.has(p))) return true
  if (meta.staffBypass && (await adminLevel(interaction.user.id)) >= AdminLevel.Admin) return true
  await interaction.reply({
    content: `You need this permission to use this command: ${meta.permissions.map(permissionLabel).join(' or ')}.`,
    ephemeral: true,
  })
  return false
}

/**
 * Port of Module.commandCheck: runs before every command (unless the command sets `skipChecks`).
 * Blocks bot-banned users, enforces what the registry says the command needs (permissions, premium,
 * Tutla account), asks for ToS acceptance on first use, and gives +1 XP per command.
 * Returns false if the interaction was already answered.
 */
export async function commandCheck(interaction: RepliableInteraction, meta: CommandMeta): Promise<boolean> {
  const userId = interaction.user.id
  const user = await prisma.discordUser.findUnique({ where: { id: userId } })

  if (user?.banned && (await adminLevel(userId)) < AdminLevel.Admin) {
    await interaction.reply({
      content: '**You are banned** from using Tutla Assistance, therefore you cannot use this.',
      ephemeral: true,
    })
    return false
  }

  if (!(await permissionCheck(interaction, meta))) return false

  if (meta.premium && !(await premiumCheck(interaction))) return false

  if (!user?.tosAcceptedAt) {
    // The prompt uses up this interaction's reply, so the user re-runs the command after accepting.
    await promptTerms(interaction)
    return false
  }

  if (meta.account && !(await accountCheck(interaction))) return false

  await prisma.discordUser.update({ where: { id: userId }, data: { xp: { increment: 1 } } })
  return true
}
