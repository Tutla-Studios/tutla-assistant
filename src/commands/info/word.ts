import { SlashCommandBuilder, type ChatInputCommandInteraction } from 'discord.js'
import { CommandCategory, CommandScope } from '@/bot/command-types'
import { field, infoEmbed } from '@/bot/helpers/embeds'
import { CommandError } from '@/bot/helpers/errors'

export const scope = CommandScope.All
export const category = CommandCategory.Info
export const help = 'Shows definitions, examples and synonyms for a word.'

export const data = new SlashCommandBuilder()
  .setName('word')
  .setDescription('Get info about a word')
  .addStringOption((o) => o.setName('word').setDescription('Word to look up').setRequired(true))

interface Entry {
  word: string
  phonetic?: string
  phonetics: { text?: string; audio?: string }[]
  meanings: { partOfSpeech: string; synonyms: string[]; antonyms: string[]; definitions: { definition: string; example?: string }[] }[]
}

export async function execute(ctx: ChatInputCommandInteraction) {
  const word = ctx.options.getString('word', true).trim()
  await ctx.deferReply({ ephemeral: true })

  const res = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`, { signal: AbortSignal.timeout(10_000) })
  if (res.status === 404) throw new CommandError(`No definition found for \`${word}\`.`)
  if (!res.ok) throw new CommandError("The dictionary isn't answering. Try again in a minute.")
  const [entry] = (await res.json()) as Entry[]

  const embed = infoEmbed(entry.word)
  const phonetic = entry.phonetic ?? entry.phonetics.find((p) => p.text)?.text
  if (phonetic) embed.setDescription(phonetic)
  for (const m of entry.meanings.slice(0, 4)) {
    const lines = m.definitions.slice(0, 3).map((d, i) => `${i + 1}. ${d.definition}${d.example ? `\n  *${d.example}*` : ''}`)
    embed.addFields(field(m.partOfSpeech, lines.join('\n'), false))
  }
  const list = (key: 'synonyms' | 'antonyms') => [...new Set(entry.meanings.flatMap((m) => m[key]))].slice(0, 15).join(', ')
  if (list('synonyms')) embed.addFields(field('Synonyms', list('synonyms')))
  if (list('antonyms')) embed.addFields(field('Antonyms', list('antonyms')))
  await ctx.editReply({ embeds: [embed.setFooter({ text: `${word.length} characters` })] })
}
