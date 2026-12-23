import { defineCommand, slash, required } from '@/bot/command'
import { rapidApi } from '@/bot/helpers/http'
import { clip } from '@/bot/helpers/text'

export default defineCommand({
  category: 'Computing',
  help: 'Runs a piece of code and posts its output.',
  account: true,
  data: slash('program', 'Program something')
    .addStringOption(required('lang', 'Language, e.g. python'))
    .addStringOption(required('file_extension', 'e.g. py'))
    .addStringOption(required('code', 'Code to run')),

  async execute(ctx) {
    const lang = ctx.options.getString('lang', true)
    const ext = ctx.options.getString('file_extension', true)
    const code = ctx.options.getString('code', true)
    await ctx.deferReply()
    const e = await rapidApi('https://onecompiler-apis.p.rapidapi.com/api/v1/run', 'onecompiler-apis.p.rapidapi.com', {
      body: { language: lang, files: [{ name: `index.${ext}`, content: code }] },
    })
    const stderr = e.stderr ? String(e.stderr).slice(0, 700) : 'None'
    const stdout = String(e.stdout ?? '').slice(0, 900)
    await ctx.followUp(
      clip(`Code Execution: \`${e.status}\`\nStderr:\`\`\`${lang}\n${stderr}\`\`\`\nStdout:\`\`\`${lang}\n${stdout}\`\`\``),
    )
  },
})
