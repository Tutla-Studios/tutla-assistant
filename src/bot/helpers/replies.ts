/** The parts of a reply that nearly every command needs. */
import {
    ActionRowBuilder,
    AttachmentBuilder,
    ButtonBuilder,
    ButtonStyle,
    type AnyComponentBuilder,
    type ChatInputCommandInteraction,
} from 'discord.js'

/** Text only the user can see: `ctx.reply(hidden('Done.'))` */
export const hidden = (content: string) => ({ content, ephemeral: true as const })

/** For `allowedMentions`: names are shown, but nobody gets a notification. */
export const NO_PINGS: { parse: [] } = { parse: [] }

export const file = (data: Buffer, name: string) => new AttachmentBuilder(data, { name })

/** For commands that only say something: `execute: replyWith(() => 'Hello')` */
export const replyWith = (text: (ctx: ChatInputCommandInteraction) => string | Promise<string>) =>
  async (ctx: ChatInputCommandInteraction): Promise<void> => void (await ctx.reply(await text(ctx)))

export const row = <T extends AnyComponentBuilder>(...components: T[]) => new ActionRowBuilder<T>().addComponents(components)

/** As many rows as the components need. Discord fits five buttons in one. */
export const rows = <T extends AnyComponentBuilder>(components: T[]) =>
  Array.from({ length: Math.ceil(components.length / 5) }, (_, i) => row(...components.slice(i * 5, i * 5 + 5)))

export const button = (id: string, label: string, style: Exclude<ButtonStyle, ButtonStyle.Link | ButtonStyle.Premium> = ButtonStyle.Secondary) =>
  new ButtonBuilder().setCustomId(id).setLabel(label).setStyle(style)

export const linkButton = (label: string, url: string) => new ButtonBuilder().setLabel(label).setStyle(ButtonStyle.Link).setURL(url)
