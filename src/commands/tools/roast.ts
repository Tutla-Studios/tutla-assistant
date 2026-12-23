import { defineCommand, slash, required } from '@/bot/command'

export default defineCommand({
  category: 'Tools',
  help: 'Insults the user you pick with a randomly chosen roast.',
  data: slash('roast', 'Roast/Insult')
    .addUserOption(required('user', 'User to roast')),

  async execute(ctx) {
    const target = ctx.options.getUser('user', true)
    const res = await fetch('https://evilinsult.com/generate_insult.php?lang=en&type=json')
    const data = await res.json() as { insult: string }
    await ctx.reply(`${target} ${data.insult}`)
  },
})
