import { SlashCommandBuilder, type ChatInputCommandInteraction } from 'discord.js'
import { CommandCategory, CommandScope } from '@/bot/command-types'
import { field, infoEmbed, when } from '@/bot/helpers/embeds'
import { CommandError } from '@/bot/helpers/errors'
import { rapidApi } from '@/bot/helpers/http'

export const scope = CommandScope.All
export const category = CommandCategory.Computing
export const help = 'Shows the registration details of a domain.'

export const data = new SlashCommandBuilder()
  .setName('whois')
  .setDescription('Get a domain whois data')
  .addStringOption((o) => o.setName('domain').setDescription('Domain name').setRequired(true))

export async function execute(ctx: ChatInputCommandInteraction) {
  const typed = ctx.options.getString('domain', true).trim()
  const domain = typed.replace(/^https?:\/\//i, '').replace(/\/.*$/, '').toLowerCase()
  await ctx.deferReply()
  const e = await rapidApi<Record<string, string | undefined>>('https://whois40.p.rapidapi.com/whois', 'whois40.p.rapidapi.com', { params: { q: domain } })
  if (!e.domainName) throw new CommandError(`No registration found for \`${domain}\`.`)
  const each = (text: string | undefined, split: RegExp) => [...new Set((text ?? '').split(split).filter(Boolean))].join('\n').toLowerCase()

  await ctx.editReply({
    embeds: [
      infoEmbed(e.domainName.toLowerCase()).addFields(
        field('Registrar', e.registrar, false),
        field('Registered', when(e.creationDate), false),
        field('Updated', when(e.updatedDate), false),
        field('Expires', when(e.registryExpiryDate ?? e.registrarRegistrationExpirationDate), false),
        field('Name servers', each(e.nameServer, /\s+/)),
        field('Status', (e.domainStatus ?? '').split(/\s+/).filter((w) => w && !w.startsWith('http')).join('\n')),
        field('DNSSEC', e.dnssec),
      ),
    ],
  })
}
