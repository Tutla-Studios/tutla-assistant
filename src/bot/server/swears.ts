/** Finds common English swear words, also when they are disguised a little ("sh1t", "f u c k", "fuuuck"). */

const WORDS = `
arse arsehole ass asshole asshat bastard bitch bollocks bullshit clusterfuck cock cocksucker coon cum cumshot cunt dick dickhead dildo
dipshit douche douchebag dumbass dyke fag faggot fuck fucker fuckface fuckwit goddamn gook handjob horseshit jackass jerkoff jizz kike
motherfucker nigga nigger paki piss prick pussy rape retard shit shitface shithead shitty slut spic tit tits titties tosser tranny twat
wank wanker wetback whore
`.trim().split(/\s+/)

const ENDINGS = ['s', 'es', 'ed', 'er', 'ers', 'ing', 'in', 'y', 'ty', 'ting', 'ted', 'ter', 'z']
const ALL = new Set(WORDS.flatMap((w) => [w, ...ENDINGS.map((e) => w + e)]))
// Ordinary words that the endings would make.
for (const fine of ['asses', 'assy', 'cocky', 'cocker', 'cooning', 'cumin', 'dicker', 'pricked', 'pricking', 'raper', 'spicy', 'spiced', 'spices', 'titter', 'titters', 'tited', 'titer', 'cumer', 'arsed']) ALL.delete(fine)

const LOOKALIKES: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '@': 'a', $: 's', '!': 'i', '|': 'i' }

/** Lower case, without accents, and with digits and signs read as the letters they look like. */
export const plain = (text: string) => text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()

export function hasSwear(text: string): boolean {
  const readable = plain(text).replace(/[013457@$!|](?=\p{L})|(?<=\p{L})[0134570@$](?=[^\p{L}]|$)/gu, (c) => LOOKALIKES[c] ?? c)
  // "f u c k" and "f.u.c.k"
  const joined = readable.replace(/(?<![a-z])[a-z](?:[\s._*-]+[a-z](?![a-z])){2,}/g, (m) => m.replace(/[^a-z]/g, ''))
  return joined.split(/[^a-z]+/).some((word) => ALL.has(word) || (/(.)\1\1/.test(word) && (ALL.has(word.replace(/(.)\1+/g, '$1')) || ALL.has(word.replace(/(.)\1{2,}/g, '$1$1')))))
}

const letter = (c: string | undefined) => !!c && /[\p{L}\p{N}]/u.test(c)

/** Whether a word or phrase is in the text, and not as part of another word. */
export function hasPhrase(text: string, phrases: readonly string[]): boolean {
  const t = plain(text)
  return phrases.some((phrase) => {
    const p = plain(phrase)
    for (let at = t.indexOf(p); at !== -1; at = t.indexOf(p, at + 1)) {
      if (!(letter(p[0]) && letter(t[at - 1])) && !(letter(p.at(-1)) && letter(t[at + p.length]))) return true
    }
    return false
  })
}

/** Letters and signs outside ASCII. Emojis, and the quotes and dashes phones type by themselves, are fine. */
export const hasNonAscii = (text: string) =>
  /[^\x00-\x7f]/.test(text.replace(/[\p{Extended_Pictographic}\p{Emoji_Modifier}\p{Regional_Indicator}‍️⃣‘’‚“”„–—…• ]/gu, ''))
