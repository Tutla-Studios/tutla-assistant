import { CommandCategory, CommandScope } from '@/bot/command-types'
import { submitCommand } from '@/systems/tracker/submit'

export const scope = CommandScope.All
export const category = CommandCategory.Bot
export const help = 'Reports a bug in any Tutla project to the public tracker. Pick somebody as the author to give them the credit. You do not need a Tutla account.'
export const cooldown = 10

export const { data, execute, modal, autocomplete } = submitCommand({
  name: 'report',
  type: 'BUG',
  description: 'Report a bug in a Tutla project',
  window: 'Bug in',
  authorOption: 'Who found it, if it was not you. They get the credit',
  titleHint: 'The bug in a few words.',
  detailsHint: 'What you did, what happened, and what should have happened.',
})
