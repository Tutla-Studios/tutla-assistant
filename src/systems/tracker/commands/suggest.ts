import { CommandCategory, CommandScope } from '@/bot/command-types'
import { submitCommand } from '@/systems/tracker/submit'

export const scope = CommandScope.All
export const category = CommandCategory.Bot
export const help = 'Sends an idea for any Tutla project to the public tracker. Pick somebody as the author to give them the credit. You do not need a Tutla account.'
export const cooldown = 10

export const { data, execute, modal, autocomplete } = submitCommand({
  name: 'suggest',
  type: 'IDEA',
  description: 'Suggest an idea for a Tutla project',
  window: 'Idea for',
  authorOption: 'Who came up with it, if it was not you. They get the credit',
  titleHint: 'Your idea in a few words.',
  detailsHint: 'What it should do, and why it would be useful.',
})
