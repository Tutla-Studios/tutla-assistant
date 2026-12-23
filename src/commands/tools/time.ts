import { SlashCommandBuilder, type AutocompleteInteraction, type ChatInputCommandInteraction } from 'discord.js'
import { CommandCategory, CommandScope } from '@/bot/command-types'
import { field, infoEmbed, when } from '@/bot/helpers/embeds'
import { CommandError } from '@/bot/helpers/errors'
import { findZone, formatInZone, offsetLabel, parseInZone, searchZones } from '@/commands/tools/data/timezones'

export const scope = CommandScope.All
export const category = CommandCategory.Tools
export const help = 'Converts a date and time from one timezone to another. Search timezones by city, country or abbreviation.'
export const example = '/time time:now from_tz:Asia/Kolkata to_tz:America/New_York'

export const data = new SlashCommandBuilder()
  .setName('time')
  .setDescription('Convert timezones')
  .addStringOption((opt) =>
    opt.setName('time').setDescription('e.g. now, 14:30, 2:30pm or 2024-01-03 14:30:00').setRequired(true).setMaxLength(40),
  )
  .addStringOption((opt) => opt.setName('from_tz').setDescription('Timezone the time is in (e.g. Asia/Kolkata)').setRequired(true).setAutocomplete(true))
  .addStringOption((opt) => opt.setName('to_tz').setDescription('Timezone to convert to (e.g. America/New_York)').setRequired(true).setAutocomplete(true))

export async function autocomplete(ctx: AutocompleteInteraction) {
  const now = new Date()
  await ctx.respond(
    searchZones(ctx.options.getFocused()).slice(0, 25).map((z) => ({ name: `${z.replaceAll('_', ' ')} (${offsetLabel(now, z)})`, value: z })),
  )
}

export async function execute(ctx: ChatInputCommandInteraction) {
  const zone = (option: string) => {
    const typed = ctx.options.getString(option, true)
    const found = findZone(typed)
    if (!found) throw new CommandError(`I don't know the timezone \`${typed}\`. Pick one from the list, or type a city.`)
    return found
  }
  const from = zone('from_tz')
  const to = zone('to_tz')
  const at = parseInZone(ctx.options.getString('time', true), from)
  if (!at) throw new CommandError("I couldn't read that time. Try `now`, `14:30`, `2:30pm` or `2024-01-03 14:30:00`.")

  const line = (z: string) => `**${formatInZone(at, z)}**\n${offsetLabel(at, z)}`
  await ctx.reply({
    embeds: [
      infoEmbed('Timezones').addFields(
        field(from.replaceAll('_', ' '), line(from)),
        field(to.replaceAll('_', ' '), line(to)),
        field('For you', when(at), false),
      ),
    ],
  })
}
