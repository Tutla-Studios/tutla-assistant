import { SlashCommandBuilder, type AutocompleteInteraction, type ChatInputCommandInteraction } from 'discord.js'
import { CommandCategory, CommandScope } from '@/bot/command-types'
import { currencyName, dollarRates, findCurrency, searchCurrencies } from '@/commands/tools/data/currencies'
import { infoEmbed } from '@/bot/helpers/embeds'
import { CommandError } from '@/bot/helpers/errors'
import { UNIT_TYPES, findUnit, formatNumber, searchUnits, unitLabel, type UnitType } from '@/commands/tools/data/units'

export const scope = CommandScope.All
export const category = CommandCategory.Tools
export const help =
  'Converts currencies and over 200 units: length, weight, temperature, speed, data, energy and more. Pick a type, then choose units from the list.'
export const example = '/convert type:Length amount:5 from:mi to:km'

const types: Record<string, UnitType> = UNIT_TYPES

export const data = new SlashCommandBuilder()
  .setName('convert')
  .setDescription('Convert currencies and units')
  .addStringOption((opt) =>
    opt
      .setName('type')
      .setDescription('What to convert')
      .setRequired(true)
      .addChoices({ name: 'Currency', value: 'currency' }, ...Object.entries(types).map(([value, t]) => ({ name: t.label, value }))),
  )
  .addNumberOption((opt) => opt.setName('amount').setDescription('Amount to convert').setRequired(true))
  .addStringOption((opt) => opt.setName('from').setDescription('Unit or currency to convert from').setRequired(true).setAutocomplete(true))
  .addStringOption((opt) => opt.setName('to').setDescription('Unit or currency to convert to').setRequired(true).setAutocomplete(true))

export async function autocomplete(ctx: AutocompleteInteraction) {
  const type = ctx.options.getString('type')
  const focused = ctx.options.getFocused(true)
  // Converting something to itself is never useful.
  const other = ctx.options.getString(focused.name === 'from' ? 'to' : 'from')

  if (type === 'currency') {
    const found = searchCurrencies(Object.keys(await dollarRates()), focused.value).filter((c) => c !== other)
    await ctx.respond(found.slice(0, 25).map((c) => ({ name: `${currencyName(c)} (${c})`.slice(0, 100), value: c })))
    return
  }
  if (type && types[type]) {
    const found = searchUnits(types[type], focused.value).filter((u) => u.symbol !== other)
    await ctx.respond(found.slice(0, 25).map((u) => ({ name: unitLabel(u), value: u.symbol })))
    return
  }
  await ctx.respond([{ name: 'Choose a type first', value: '-' }])
}

export async function execute(ctx: ChatInputCommandInteraction) {
  const type = ctx.options.getString('type', true)
  const amount = ctx.options.getNumber('amount', true)
  const from = ctx.options.getString('from', true)
  const to = ctx.options.getString('to', true)

  if (type === 'currency') {
    await ctx.deferReply()
    const rates = await dollarRates().catch(() => {
      throw new CommandError("Couldn't get today's exchange rates. Try again in a minute.")
    })
    const codes = Object.keys(rates)
    const [a, b] = [findCurrency(codes, from), findCurrency(codes, to)]
    if (!a || !b) throw new CommandError(`I don't know the currency \`${a ? to : from}\`. Pick one from the list.`)
    const money = (value: number, code: string) =>
      `${value.toLocaleString('en', { minimumFractionDigits: 2, maximumFractionDigits: Math.abs(value) < 1 ? 6 : 2 })} ${code}`
    const rate = rates[b] / rates[a]
    await ctx.editReply({
      embeds: [
        infoEmbed('Currency')
          .setDescription(`## ${money(amount, a)} = ${money(amount * rate, b)}`)
          .setFooter({ text: `1 ${a} = ${formatNumber(Number(rate.toPrecision(6)))} ${b} · ${currencyName(a)} to ${currencyName(b)} · updated daily` }),
      ],
    })
    return
  }

  const units = types[type]
  const [a, b] = [findUnit(units, from), findUnit(units, to)]
  if (!a || !b) {
    throw new CommandError(`\`${a ? to : from}\` isn't a unit of ${units.label.toLowerCase()}. Pick one from the list.`)
  }
  const result = b.fromBase(a.toBase(amount))
  await ctx.reply({
    embeds: [
      infoEmbed(units.label)
        .setDescription(`## ${formatNumber(amount)} ${a.symbol} = ${formatNumber(result)} ${b.symbol}`)
        .setFooter({ text: `${a.name} to ${b.name}` }),
    ],
  })
}
