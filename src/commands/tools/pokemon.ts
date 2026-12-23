import { SlashCommandBuilder, type ChatInputCommandInteraction } from 'discord.js'
import { field, infoEmbed } from '@/bot/helpers/embeds'
import { CommandError } from '@/bot/helpers/errors'
import { clip } from '@/bot/helpers/text'
import { CommandCategory, CommandScope } from '@/bot/command-types'

export const scope = CommandScope.All
export const category = CommandCategory.Tools
export const help = 'Looks up a Pokémon by name or number.'

export const data = new SlashCommandBuilder()
  .setName('pokemon')
  .setDescription("Get a pokemon character's data")
  .addStringOption((opt) =>
    opt.setName('pokemon').setDescription('Pokemon name or ID').setRequired(true),
  )

const title = (s: string) => s.replace(/(^|-)([a-z])/g, (_, dash: string, c: string) => (dash ? ' ' : '') + c.toUpperCase())

export async function execute(ctx: ChatInputCommandInteraction) {
  await ctx.deferReply()
  const name = ctx.options.getString('pokemon', true).trim().toLowerCase().replace(/\s+/g, '-')

  const res = await fetch(`https://pokeapi.co/api/v2/pokemon/${encodeURIComponent(name)}`)
  if (!res.ok) throw new CommandError(`There's no Pokémon called \`${name}\`.`)
  const data = await res.json() as any

  const embed = infoEmbed(`${title(data.name)} #${data.id}`)
    .addFields(
      field('Type', data.types.map((t: any) => title(t.type.name)).join(', ')),
      field('Height', `${data.height / 10} m`),
      field('Weight', `${data.weight / 10} kg`),
      field('Abilities', data.abilities.map((a: any) => title(a.ability.name)).join(', '), false),
      ...data.stats.map((s: any) => field(title(s.stat.name), s.base_stat)),
      // Some Pokémon know enough moves to go over the limit.
      field(`Moves (${data.moves.length})`, clip(data.moves.map((m: any) => title(m.move.name)).join(', '), 600), false),
    )
  const art = data.sprites?.other?.['official-artwork']?.front_default ?? data.sprites?.front_default
  if (art) embed.setThumbnail(art)
  await ctx.editReply({ embeds: [embed] })
}
