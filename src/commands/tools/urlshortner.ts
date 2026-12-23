import { SlashCommandBuilder, type ChatInputCommandInteraction } from 'discord.js'
import { CommandCategory, CommandScope } from '@/bot/command-types'
import { CommandError } from '@/bot/helpers/errors'
import { fetchJson } from '@/bot/helpers/http'

export const scope = CommandScope.All
export const category = CommandCategory.Tools
export const help = 'Makes a short link out of a long one.'

export const data = new SlashCommandBuilder()
  .setName('urlshortner')
  .setDescription('Shorten a url')
  .addStringOption((opt) =>
    opt.setName('url').setDescription('URL to shorten').setRequired(true),
  )

export async function execute(ctx: ChatInputCommandInteraction) {
  const typed = ctx.options.getString('url', true).trim()
  const url = URL.parse(/^[a-z][a-z0-9+.-]*:/i.test(typed) ? typed : `https://${typed}`)
  if (!url || !/^https?:$/.test(url.protocol) || !url.hostname.includes('.')) throw new CommandError("That doesn't look like a link.")

  await ctx.deferReply({ ephemeral: true })
  // v.gd belongs to the same people, and steps in when is.gd is busy.
  for (const host of ['is.gd', 'v.gd']) {
    const data = await fetchJson<{ shorturl?: string; errormessage?: string }>(
      `https://${host}/create.php?format=json&url=${encodeURIComponent(url.href)}`,
      { signal: AbortSignal.timeout(8000) },
    ).catch(() => null)
    if (data?.shorturl) {
      await ctx.editReply(data.shorturl)
      return
    }
  }
  throw new CommandError("Couldn't shorten that link.")
}
