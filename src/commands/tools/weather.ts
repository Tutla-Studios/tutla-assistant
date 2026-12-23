import { SlashCommandBuilder, type ChatInputCommandInteraction } from 'discord.js'
import { CommandCategory, CommandScope } from '@/bot/command-types'
import { field, infoEmbed } from '@/bot/helpers/embeds'
import { CommandError } from '@/bot/helpers/errors'

export const scope = CommandScope.All
export const category = CommandCategory.Tools
export const help = "Shows today's weather for a city."
export const example = '/weather city:Tokyo'

export const data = new SlashCommandBuilder()
  .setName('weather')
  .setDescription("Get a city's weather data")
  .addStringOption((opt) =>
    opt.setName('city').setDescription('City name').setRequired(true),
  )

export async function execute(ctx: ChatInputCommandInteraction) {
  await ctx.deferReply()
  const city = ctx.options.getString('city', true)

  const res = await fetch(`https://wttr.in/${encodeURIComponent(city)}?format=j1`, { signal: AbortSignal.timeout(15_000) }).catch(() => null)
  const data = res?.ok ? await res.json().catch(() => null) : null
  const w = data?.current_condition?.[0]
  if (!w) throw new CommandError(`Couldn't get the weather for \`${city}\`.`)
  const area = data.nearest_area?.[0]
  const place = [area?.areaName?.[0]?.value, area?.country?.[0]?.value].filter(Boolean).join(', ')
  const today = data.weather?.[0]

  await ctx.editReply({
    embeds: [
      infoEmbed(`Weather in ${city}`)
        .setDescription(`**${w.weatherDesc[0].value.trim()}**, ${w.temp_C}°C (${w.temp_F}°F)`)
        .addFields(
          field('Feels like', `${w.FeelsLikeC}°C (${w.FeelsLikeF}°F)`),
          field('Today', today && `${today.mintempC}°C to ${today.maxtempC}°C`),
          field('Humidity', `${w.humidity}%`),
          field('Wind', `${w.windspeedKmph} km/h ${w.winddir16Point}`),
          field('Rain', `${w.precipMM} mm`),
          field('Clouds', `${w.cloudcover}%`),
        )
        .setFooter({ text: place ? `Measured near ${place}` : 'wttr.in' }),
    ],
  })
}
