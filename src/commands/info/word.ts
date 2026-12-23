import { defineCommand, slash, required } from '@/bot/command'
import { field, infoEmbed } from '@/bot/helpers/embeds'
import { CommandError } from '@/bot/helpers/errors'

interface Entry {
  word: string
  phonetic?: string
  phonetics: { text?: string; audio?: string }[]
  meanings: { partOfSpeech: string; synonyms: string[]; antonyms: string[]; definitions: { definition: string; example?: string }[] }[]
}

export default defineCommand({
  category: 'Info',
  help: 'Shows definitions, examples and synonyms for a word.',
  data: slash('word', 'Get info about a word').addStringOption(required('word', 'Word to look up')),

  async execute(ctx) {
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
  },
})
