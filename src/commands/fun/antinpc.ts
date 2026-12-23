import { defineCommand, slash } from '@/bot/command'
import { pick } from '@/bot/helpers/random'
import { NPC_PHRASES } from './data'
import { replyWith } from '@/bot/helpers/replies'

export default defineCommand({
  category: 'Fun',
  help: 'Posts a random comeback for people acting like NPCs.',
  data: slash('antinpc', 'Deal with NPCs'),

  execute: replyWith(() => pick(NPC_PHRASES)),
})
