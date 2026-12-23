import { defineCommand, slash, required } from '@/bot/command'
import { MessageFlags } from 'discord.js'
import { isPremium } from '@/bot/helpers/checks'
import { hidden } from '@/bot/helpers/replies'

export default defineCommand({
  category: 'Fun',
  help: "Jokingly reveals a user's most visited site.",
  data: slash('activesite', 'Find the most visited site of a user').addUserOption(required('user', 'User')),

  async execute(ctx) {
    const user = ctx.options.getUser('user', true)
    await ctx.reply(hidden('Finding more about user 🔍...'))
    const name = user.globalName ?? user.username
    const site = (await isPremium(user.id).catch(() => false)) ? 'x.com (good boi)' : 'the p hub (100% real data) :skull:'
    await ctx.followUp({ content: `Most active site ${name} is on: || ${site} ||`, flags: MessageFlags.SuppressNotifications })
  },
})
