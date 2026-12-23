import {
  ActionRowBuilder,
  ModalBuilder,
  SlashCommandBuilder,
  TextInputBuilder,
  TextInputStyle,
  type ChatInputCommandInteraction,
} from 'discord.js'
import { CommandCategory, CommandScope, type CommandMeta } from '@/bot/command-types'
import { prisma } from '@/lib/database/prisma'
import { botStats, editUser, publishChangelog, restart } from '@/lib/account/admin'
import { AdminLevel, EDITABLE, type EditableField } from '@/lib/account/admin-levels'
import { adminLevel } from '@/bot/helpers/checks'
import { recentLogs } from '@/bot/log-capture'

export const scope = CommandScope.All
export const category = CommandCategory.Bot
export const staff = true
export const subcommands: Record<string, CommandMeta> = {
  changelog: { help: 'Publishes release notes, which /changelog shows.' },
  log: { help: "Shows the bot's recent logs." },
  shell: { help: 'Runs a maintenance action on the bot.' },
  premium: { help: "Gives a user premium in the bot, or takes it away. It doesn't change their Tutla account." },
  ban: { help: 'Bans a user from using the bot, or unbans them.' },
  edit: { help: "Changes a user's stored data, such as coins or XP." },
}
// Checks the level itself, and has to work for staff who are banned or haven't accepted the terms.
export const skipChecks = true

export const data = new SlashCommandBuilder()
  .setName('panel')
  .setDescription('Tutla Assistance Admin Panel')
  .addSubcommand((s) => s.setName('log').setDescription('Recent bot logs'))
  .addSubcommand((s) =>
    s
      .setName('shell')
      .setDescription('Tutla Shell')
      .addStringOption((o) =>
        o
          .setName('execution')
          .setDescription('Shell command')
          .setRequired(true)
          .addChoices(
            { name: 'ldb – print the user database', value: 'ldb' },
            { name: 'stats – bot status', value: 'stats' },
            { name: 'sp – restart the bot', value: 'sp' },
          ),
      ),
  )
  .addSubcommand((s) =>
    s
      .setName('premium')
      .setDescription('Toggle premium for a user')
      .addUserOption((o) => o.setName('user').setDescription('User').setRequired(true)),
  )
  .addSubcommand((s) =>
    s
      .setName('ban')
      .setDescription('Toggle bot-ban for a user')
      .addUserOption((o) => o.setName('user').setDescription('User').setRequired(true)),
  )
  .addSubcommand((s) =>
    s
      .setName('changelog')
      .setDescription('Publish release notes to /changelog')
      .addStringOption((o) => o.setName('version').setDescription('Version, e.g. 3.1').setRequired(true).setMaxLength(20)),
  )
  .addSubcommand((s) =>
    s
      .setName('edit')
      .setDescription('Edit user data')
      .addUserOption((o) => o.setName('user').setDescription('User').setRequired(true))
      .addStringOption((o) =>
        o
          .setName('data')
          .setDescription('Field to change')
          .setRequired(true)
          .addChoices(...Object.keys(EDITABLE).map((f) => ({ name: f, value: f }))),
      )
      .addStringOption((o) => o.setName('changed').setDescription('New value').setRequired(true)),
  )

/** The permission level each needs on the Tutla account. */
const REQUIRED: Record<string, AdminLevel> = {
  log: AdminLevel.Owner,
  shell: AdminLevel.Owner,
  edit: AdminLevel.Owner,
  changelog: AdminLevel.Owner,
  premium: AdminLevel.Premium,
  ban: AdminLevel.Moderator,
}

const block = (text: string) => '```\n' + (text.length > 1900 ? '…' + text.slice(-1900) : text) + '\n```'

async function shell(ctx: ChatInputCommandInteraction, cmd: string) {
  if (cmd === 'ldb') {
    const users = await prisma.discordUser.findMany({ orderBy: { createdAt: 'asc' } })
    const rows = users.map(
      (u) => `${u.id} coins=${u.coins} xp=${u.xp} premium=${u.premium} banned=${u.banned}`,
    )
    await ctx.reply({ content: `Tutla Shell > ldb\n${block(`discord_user (${users.length})\n` + rows.join('\n'))}`, ephemeral: true })
    return
  }
  if (cmd === 'stats') {
    const s = await botStats(ctx.client)
    const stats = [`uptime: ${s.uptime}s`, `guilds: ${s.servers}`, `ping: ${s.ping}ms`, `memory: ${s.memoryMb}MB`, `node: ${s.node}`]
    await ctx.reply({ content: `Tutla Shell > stats\n${block(stats.join('\n'))}`, ephemeral: true })
    return
  }
  await ctx.reply({ content: 'Tutla Shell > sp\nRestarting…', ephemeral: true })
  restart(ctx.user.username)
}

export async function execute(ctx: ChatInputCommandInteraction) {
  const sub = ctx.options.getSubcommand()
  // Reading the whole user table and restarting are for the highest level only.
  const execution = sub === 'shell' ? ctx.options.getString('execution', true) : null
  const needed = execution && execution !== 'stats' ? AdminLevel.Root : REQUIRED[sub]
  if ((await adminLevel(ctx.user.id)) < needed) {
    await ctx.reply({ content: `This needs a connected Tutla account with permission level ${needed} or higher.`, ephemeral: true })
    return
  }

  switch (sub) {
    case 'log':
      await ctx.reply({ content: block(recentLogs() || '(no logs yet)'), ephemeral: true })
      return

    case 'shell':
      await shell(ctx, execution!)
      return

    case 'premium':
    case 'ban': {
      const user = ctx.options.getUser('user', true)
      const field = sub === 'premium' ? 'premium' : 'banned'
      const current = await prisma.discordUser.findUnique({ where: { id: user.id }, select: { [field]: true } })
      const next = !(current as Record<string, boolean> | null)?.[field]
      await editUser(user.id, field, next, ctx.user.username)
      const msg =
        sub === 'premium'
          ? next ? `Gave ${user} premium!` : `Revoked premium off ${user}!`
          : next ? `Banned ${user}` : `Unbanned ${user}!`
      await ctx.reply({ content: msg, ephemeral: true })
      return
    }

    case 'changelog': {
      const version = ctx.options.getString('version', true)
      const customId = `panel_changelog_${ctx.id}`
      await ctx.showModal(
        new ModalBuilder()
          .setCustomId(customId)
          .setTitle(`Release notes for ${version}`)
          .addComponents(
            new ActionRowBuilder<TextInputBuilder>().addComponents(
              new TextInputBuilder().setCustomId('body').setLabel('Release notes (markdown)').setStyle(TextInputStyle.Paragraph).setMaxLength(2000),
            ),
          ),
      )
      const modal = await ctx.awaitModalSubmit({ filter: (i) => i.customId === customId, time: 15 * 60_000 }).catch(() => null)
      if (!modal) return
      await publishChangelog(version, modal.fields.getTextInputValue('body'), ctx.user.username)
      await modal.reply({ content: `Published the release notes for ${version}.`, ephemeral: true })
      return
    }

    case 'edit': {
      const user = ctx.options.getUser('user', true)
      const field = ctx.options.getString('data', true) as EditableField
      const value = await editUser(user.id, field, ctx.options.getString('changed', true), ctx.user.username)
      await ctx.reply({ content: `Edited ${field} for ${user} to ${value}`, ephemeral: true })
      return
    }
  }
}
