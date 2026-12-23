import { SlashCommandBuilder, type ChatInputCommandInteraction } from 'discord.js'
import { lookup } from 'node:dns/promises'
import { isIP } from 'node:net'
import { CommandCategory, CommandScope } from '@/bot/command-types'
import { field, infoEmbed } from '@/bot/helpers/embeds'
import { fetchJson } from '@/bot/helpers/http'

export const scope = CommandScope.All
export const category = CommandCategory.Computing
export const help = 'Shows information about an IP address or domain.'

export const data = new SlashCommandBuilder()
  .setName('ip')
  .setDescription('Get the info of an IP address')
  .addStringOption((o) => o.setName('ip').setDescription('IP address or domain').setRequired(true))

export async function execute(ctx: ChatInputCommandInteraction) {
  const host = ctx.options
    .getString('ip', true)
    .replace(/^https?:\/\//, '')
    .replace(/\/.*$/, '')
    .replace(/\s/g, '')

  let address = host
  if (!isIP(host)) {
    try {
      address = (await lookup(host)).address
    } catch {
      await ctx.reply('Unable to resolve the domain.')
      return
    }
  }

  const data = await fetchJson<Record<string, string>>(`https://ipinfo.io/${address}/json`)
  await ctx.reply({
    embeds: [
      infoEmbed(host).addFields(
        field('IP address', data.ip),
        field('Country', data.country),
        field('Region', data.region),
        field('City', data.city),
        field('Timezone', data.timezone),
        field('Coordinates', data.loc),
        field('Network', data.org, false),
        ...(data.hostname ? [field('Hostname', data.hostname, false)] : []),
      ),
    ],
  })
}
