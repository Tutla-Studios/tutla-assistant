import type { Message } from 'discord.js'
import { state } from '@/bot/state'
import { runPrefixCommand } from '@/bot/prefix'

export async function execute(message: Message) {
  // Riddance posts each day's case to #riddance-daily by webhook. A webhook can't publish to the
  // servers that follow an announcement channel, so the bot does.
  if (message.channelId === process.env.RIDDANCE_CHANNEL_ID && message.webhookId && message.crosspostable) {
    await message.crosspost().catch((err) => console.error('Publishing the Riddance case failed:', err))
    return
  }
  if (message.author.bot) return
  if (await runPrefixCommand(message).catch((err) => (console.error('Text command failed:', err), false))) return

  if (message.author.id in state.afkUsers){
    delete state.afkUsers[message.author.id];
    await message.reply(`<@${message.author.id}> is no longer AFK!`);
    return;
  }

  if (message.mentions.users.size > 0){
    for (const userId in state.afkUsers){
      if (message.mentions.has(userId) && !message.mentions.everyone){
        const msg = await message.reply(`<@${userId}> is AFK for ${state.afkUsers[userId]}`);
        setTimeout(async () => {
        try {
          await msg.delete();
        } catch {
        }
      }, 5000);
      }
    };
  }
}
