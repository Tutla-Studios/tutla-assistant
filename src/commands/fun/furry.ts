import { SlashCommandBuilder, type ChatInputCommandInteraction } from 'discord.js'
import { CommandCategory, CommandScope } from '@/bot/command-types'
import { AttachmentBuilder } from 'discord.js'
import { fetchBuffer } from '@/bot/helpers/http'
import { randInt } from '@/bot/helpers/random'

export const scope = CommandScope.All
export const category = CommandCategory.Fun
export const help = 'Posts a random picture of a "furry" (a real fox).'

export const data = new SlashCommandBuilder()
  .setName('furry')
  .setDescription('Get a random furry/fox picture')

export async function execute(ctx: ChatInputCommandInteraction) {
  await ctx.reply({ content: 'Getting furry pic...', ephemeral: true })
  const buf = await fetchBuffer(`https://randomfox.ca/images/${randInt(1, 123)}.jpg`)
  await ctx.followUp({
    content: 'Furry Pic\n:warning: REAL FURRY :warning:\n-# Click To see:',
    files: [new AttachmentBuilder(buf, { name: 'fox.jpg' }).setSpoiler(true)],
  })
}
