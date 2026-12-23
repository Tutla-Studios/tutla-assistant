import { SlashCommandBuilder, type AutocompleteInteraction, type ChatInputCommandInteraction } from 'discord.js'
import { CommandCategory, CommandScope } from '@/bot/command-types'
import { CommandError } from '@/bot/helpers/errors'
import { fetchJson } from '@/bot/helpers/http'
import { clip } from '@/bot/helpers/text'
import { infoEmbed } from '@/bot/helpers/embeds'
import { findLanguage, languageName, searchLanguages } from '@/commands/tools/data/languages'

export const scope = CommandScope.All
export const category = CommandCategory.Tools
export const help = 'Translates text between over 100 languages. Leave out the source language to have it detected.'
export const example = '/translate text:Hello to_language:Spanish'

export const data = new SlashCommandBuilder()
  .setName('translate')
  .setDescription('Translate text')
  .addStringOption((opt) => opt.setName('text').setDescription('Text to translate').setRequired(true).setMaxLength(1500))
  .addStringOption((opt) => opt.setName('to_language').setDescription('Language to translate to').setRequired(true).setAutocomplete(true))
  .addStringOption((opt) => opt.setName('from_language').setDescription('Language of the text (default: detect it)').setAutocomplete(true))

export async function autocomplete(ctx: AutocompleteInteraction) {
  const focused = ctx.options.getFocused(true)
  const choices = searchLanguages(focused.value).map((c) => ({ name: languageName(c), value: c }))
  if (focused.name === 'from_language' && 'detect'.startsWith(focused.value.trim().toLowerCase())) {
    choices.unshift({ name: 'Detect language', value: 'detect' })
  }
  await ctx.respond(choices.slice(0, 25))
}

/** [[["Hola", "Hello", …], …], null, "en", …] */
type GoogleTranslation = [[string | null, string | null][] | null, unknown, string]

export async function translate(text: string, to: string, from = 'auto'): Promise<{ text: string; from: string }> {
  const params = new URLSearchParams({ client: 'gtx', sl: from, tl: to, dt: 't', q: text })
  const [sentences, , detected] = await fetchJson<GoogleTranslation>(`https://translate.googleapis.com/translate_a/single?${params}`, {
    signal: AbortSignal.timeout(10_000),
  })
  return { text: (sentences ?? []).map((s) => s[0] ?? '').join(''), from: detected }
}

export async function execute(ctx: ChatInputCommandInteraction) {
  const language = (typed: string) => {
    const found = findLanguage(typed)
    if (!found) throw new CommandError(`I don't know the language \`${typed}\`. Pick one from the list.`)
    return found
  }
  const text = ctx.options.getString('text', true)
  const to = language(ctx.options.getString('to_language', true))
  const typedFrom = ctx.options.getString('from_language') ?? 'detect'
  const from = /^(detect|auto)/i.test(typedFrom) ? 'auto' : language(typedFrom)

  await ctx.deferReply({ ephemeral: true })
  const result = await translate(text, to, from).catch(() => {
    throw new CommandError("The translation service isn't answering. Try again in a minute.")
  })
  await ctx.editReply({
    embeds: [
      infoEmbed(`${languageName(result.from)} to ${languageName(to)}`)
        .setDescription(clip(result.text || 'Nothing to translate.', 4000))
        .addFields({ name: 'Original', value: clip(text, 1024) })
        .setFooter({ text: from === 'auto' ? `Detected ${languageName(result.from)}` : 'Google Translate' }),
    ],
  })
}
