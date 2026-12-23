import { submitCommand } from '@/systems/tracker/submit'

export default submitCommand({
  name: 'suggest',
  type: 'IDEA',
  help: 'Sends an idea for any Tutla project to the public tracker. Pick somebody as the author to give them the credit. You do not need a Tutla account.',
  description: 'Suggest an idea for a Tutla project',
  window: 'Idea for',
  authorOption: 'Who came up with it, if it was not you. They get the credit',
  titleHint: 'Your idea in a few words.',
  detailsHint: 'What it should do, and why it would be useful.',
})
