import { defineCommand, slash } from '@/bot/command'

export default defineCommand({
  category: 'Bot',
  help: 'Checks whether the bot is online and responding.',
  data: slash('ping', 'Check if the bot is alive'),

  async execute(interaction) {
    const latency = Date.now() - interaction.createdTimestamp
    await interaction.reply(`Pong! \`${latency}ms\``)
  },
})
