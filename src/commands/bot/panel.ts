import { loadQotd } from '@/bot/daily'
import {
    ModalBuilder, TextInputBuilder,
    TextInputStyle,
    type ChatInputCommandInteraction
} from 'discord.js'
import { defineCommand, slash, required, subcommand } from '@/bot/command'
import { prisma } from '@/lib/database/prisma'
import { botStats, editUser, publishChangelog, restart } from '@/lib/account/admin'
import { AdminLevel, EDITABLE, type EditableField } from '@/lib/account/admin-levels'
import { adminLevel } from '@/bot/helpers/checks'
import { recentLogs } from '@/bot/log-capture'
import { hidden, row } from '@/bot/helpers/replies'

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
    await ctx.reply(hidden(`Tutla Shell > ldb\n${block(`discord_user (${users.length})\n` + rows.join('\n'))}`))
    return
  }
  if (cmd === 'reload') {
    // Premium and ban status are read live from the database; this refreshes the cached question of the day.
    await loadQotd()
    await ctx.reply(hidden('Tutla Shell > reload\nReloaded bot data.'))
    return
  }
  if (cmd === 'stats') {
    const s = await botStats(ctx.client)
    const stats = [`uptime: ${s.uptime}s`, `guilds: ${s.servers}`, `ping: ${s.ping}ms`, `memory: ${s.memoryMb}MB`, `node: ${s.node}`]
    await ctx.reply(hidden(`Tutla Shell > stats\n${block(stats.join('\n'))}`))
    return
  }
  await ctx.reply(hidden('Tutla Shell > sp\nRestarting…'))
  restart(ctx.user.username)
}

export default defineCommand({
  category: 'Bot',
  staff: true,
  // Checks the level itself, and has to work for staff who are banned or haven't accepted the terms.
  skipChecks: true,
  subcommands: {
    changelog: { help: 'Publishes release notes, which /changelog shows.' },
    log: { help: "Shows the bot's recent logs." },
    shell: { help: 'Runs a maintenance action on the bot.' },
    premium: { help: "Gives a user premium in the bot, or takes it away. It doesn't change their Tutla account." },
    ban: { help: 'Bans a user from using the bot, or unbans them.' },
    edit: { help: "Changes a user's stored data, such as coins or XP." },
  },
  data: slash('panel', 'Tutla Assistance Admin Panel')
    .addSubcommand(subcommand('log', 'Recent bot logs'))
    .addSubcommand(
      subcommand('shell', 'Tutla Shell')
        .addStringOption((o) =>
          o
            .setName('execution')
            .setDescription('Shell command')
            .setRequired(true)
            .addChoices(
              { name: 'ldb – print the user database', value: 'ldb' },
              { name: 'stats – bot status', value: 'stats' },
              { name: 'sp – restart the bot', value: 'sp' },
              { name: 'reload – refresh cached data, like the question of the day', value: 'reload' },
            ),
        ),
    )
    .addSubcommand(
      subcommand('premium', 'Toggle premium for a user')
        .addUserOption(required('user', 'User')),
    )
    .addSubcommand(
      subcommand('ban', 'Toggle bot-ban for a user')
        .addUserOption(required('user', 'User')),
    )
    .addSubcommand(
      subcommand('changelog', 'Publish release notes to /changelog')
        .addStringOption((o) => o.setName('version').setDescription('Version, e.g. 3.1').setRequired(true).setMaxLength(20)),
    )
    .addSubcommand(
      subcommand('edit', 'Edit user data')
        .addUserOption(required('user', 'User'))
        .addStringOption((o) =>
          o
            .setName('data')
            .setDescription('Field to change')
            .setRequired(true)
            .addChoices(...Object.keys(EDITABLE).map((f) => ({ name: f, value: f }))),
        )
        .addStringOption(required('changed', 'New value')),
    ),

  async execute(ctx) {
    const sub = ctx.options.getSubcommand()
    // Reading the whole user table and restarting are for the highest level only.
    const execution = sub === 'shell' ? ctx.options.getString('execution', true) : null
    const needed = execution && execution !== 'stats' ? AdminLevel.Root : REQUIRED[sub]
    if ((await adminLevel(ctx.user.id)) < needed) {
      await ctx.reply(hidden(`This needs a connected Tutla account with permission level ${needed} or higher.`))
      return
    }

    switch (sub) {
      case 'log':
        await ctx.reply(hidden(block(recentLogs() || '(no logs yet)')))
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
        await ctx.reply(hidden(msg))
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
              row(
                new TextInputBuilder().setCustomId('body').setLabel('Release notes (markdown)').setStyle(TextInputStyle.Paragraph).setMaxLength(2000),
              ),
            ),
        )
        const modal = await ctx.awaitModalSubmit({ filter: (i) => i.customId === customId, time: 15 * 60_000 }).catch(() => null)
        if (!modal) return
        await publishChangelog(version, modal.fields.getTextInputValue('body'), ctx.user.username)
        await modal.reply(hidden(`Published the release notes for ${version}.`))
        return
      }

      case 'edit': {
        const user = ctx.options.getUser('user', true)
        const field = ctx.options.getString('data', true) as EditableField
        const value = await editUser(user.id, field, ctx.options.getString('changed', true), ctx.user.username)
        await ctx.reply(hidden(`Edited ${field} for ${user} to ${value}`))
        return
      }
    }
  },
})
