/** A message with variables in it, as made in the dashboard's editor and in /embed. Also runs in the browser. */

export interface EmbedSpec {
  title: string
  url: string
  description: string
  /** "#rrggbb", or empty. */
  color: string
  authorName: string
  authorIcon: string
  authorUrl: string
  footer: string
  footerIcon: string
  image: string
  thumbnail: string
  /** Show the time it was sent. */
  timestamp: boolean
  fields: { name: string; value: string; inline: boolean }[]
}

export interface MessageSpec {
  content: string
  embed: EmbedSpec | null
}

/** Discord's limits. They count after the variables are filled in. */
export const LIMITS = {
  content: 2000,
  title: 256,
  description: 4096,
  authorName: 256,
  footer: 2048,
  fieldName: 256,
  fieldValue: 1024,
  fields: 25,
  /** All the text in an embed together. */
  total: 6000,
  url: 2048,
} as const

export const emptyEmbed = (): EmbedSpec => ({
  title: '', url: '', description: '', color: '#cdb17f', authorName: '', authorIcon: '', authorUrl: '',
  footer: '', footerIcon: '', image: '', thumbnail: '', timestamp: false, fields: [],
})

export const textMessage = (content: string): MessageSpec => ({ content, embed: null })
export const embedMessage = (embed: Partial<EmbedSpec>, content = ''): MessageSpec => ({ content, embed: { ...emptyEmbed(), ...embed } })

/** Everything in a message that can hold variables. */
export function specTexts(spec: MessageSpec): string[] {
  const e = spec.embed
  return [
    spec.content,
    ...(e ? [e.title, e.url, e.description, e.authorName, e.authorIcon, e.authorUrl, e.footer, e.footerIcon, e.image, e.thumbnail, ...e.fields.flatMap((f) => [f.name, f.value])] : []),
  ]
}

export function isEmpty(spec: MessageSpec): boolean {
  const e = spec.embed
  return !spec.content.trim() && !(e && (e.title || e.description || e.authorName || e.footer || e.image || e.thumbnail || e.fields.length))
}
