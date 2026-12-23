import { defineCommand, slash, required } from '@/bot/command'
import { clip } from '@/bot/helpers/text'
import { joshify } from './text'
import { replyWith } from '@/bot/helpers/replies'

export default defineCommand({
  category: 'Fun',
  help: 'Ruins the grammar of whatever you type.',
  data: slash('joshify', 'Ruin grammar').addStringOption(required('input', 'Text to ruin')),

  execute: replyWith((ctx) => clip(joshify(ctx.options.getString('input', true)))),
})
