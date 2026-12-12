import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ComponentType,
  type ChatInputCommandInteraction,
} from 'discord.js'
import { prisma } from '@/lib/prisma'
import { AccountUnavailableError, accountForDiscord, type LinkedAccount } from '@/lib/account'
import { permissionLabel, type CommandMeta } from '@/bot/commands/types'
import { premiumUrl, siteUrl } from '@/lib/urls'
import { CommandError } from './http'

export const TOS_URL = 'https://tutla.net/legal'

/**
 * Admin levels (from the Python bot's Utils.getAdminLevel):
 * 0 user · 1 can add/remove premium · 2 admin commands (counts as premium, can't be bot-banned)
 * 3 can bot-ban users · 4 owner (logs, shell, edit user data)
 */
export enum AdminLevel {
  User = 0,
  Premium = 1,
  Admin = 2,
  Moderator = 3,
  Owner = 4,
}

/** Admin levels live in the database. Set the first owner with `npm run bot:admin -- <discord id> 4`. */
export async function getAdminLevel(userId: string): Promise<number> {
  const user = await prisma.discordUser.findUnique({ where: { id: userId }, select: { adminLevel: true } })
  return user?.adminLevel ?? AdminLevel.User
}

/** The user's connected Tutla account, or null. Tells the user to try again when it can't be known. */
async function linkedAccount(userId: string): Promise<LinkedAccount | null> {
  try {
    return await accountForDiscord(userId)
  } catch (err) {
    if (!(err instanceof AccountUnavailableError)) throw err
    throw new CommandError("Couldn't check your Tutla account right now. Try again in a minute.")
  }
}

/**
 * True if the user has premium: their connected Tutla account has Tutla Premium, they were given it
 * with /panel premium, or they are admin level 2+.
 */
export async function isPremium(userId: string): Promise<boolean> {
  const user = await prisma.discordUser.findUnique({
    where: { id: userId },
    select: { premium: true, adminLevel: true },
  })
  if (user?.premium || (user?.adminLevel ?? 0) >= AdminLevel.Admin) return true
  return ((await linkedAccount(userId))?.premiumTier ?? 0) > 0
}

/** Ask the user to accept the Terms of Service. Resolves true once accepted. */
async function promptTerms(interaction: ChatInputCommandInteraction): Promise<boolean> {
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
async function accountCheck(interaction: ChatInputCommandInteraction): Promise<boolean> {
  if (await linkedAccount(interaction.user.id)) return true
  await interaction.reply({
    content: 'This command needs a Tutla account. Connect yours, then run the command again.',
    components: [buildConnectRow(interaction.user.id)],
    ephemeral: true,
  })
  return false
}

/** True if the user has premium. Otherwise tells them how to get it, and returns false. */
async function premiumCheck(interaction: ChatInputCommandInteraction): Promise<boolean> {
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
async function permissionCheck(interaction: ChatInputCommandInteraction, meta: CommandMeta, isAdmin: boolean): Promise<boolean> {
  if (!meta.permissions?.length) return true
  if (meta.permissions.some((p) => interaction.memberPermissions?.has(p))) return true
  if (meta.staffBypass && isAdmin) return true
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
export async function commandCheck(interaction: ChatInputCommandInteraction, meta: CommandMeta): Promise<boolean> {
  const userId = interaction.user.id
  const user = await prisma.discordUser.findUnique({ where: { id: userId } })
  const isAdmin = (user?.adminLevel ?? 0) >= AdminLevel.Admin

  if (user?.banned && !isAdmin) {
    await interaction.reply({
      content: '**You are banned** from using Tutla Assistance, therefore you cannot use this.',
      ephemeral: true,
    })
    return false
  }

  if (!(await permissionCheck(interaction, meta, isAdmin))) return false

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
