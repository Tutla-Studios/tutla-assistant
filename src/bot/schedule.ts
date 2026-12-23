/** Everything that happens by the clock. What is due is in the database, so nothing is missed by a restart. */
import type { Client } from 'discord.js'
import { prisma } from '@/lib/database/prisma'
import { runPendingDeletes } from '@/systems/autodelete/autodelete'
import { runAutoMessages } from '@/systems/automessages/automessages'
import { cleanForms } from '@/systems/forms/forms'
import { runGiveaways } from '@/systems/giveaways/giveaways'
import { earnFromVoice } from '@/systems/levels/levels'

const SECOND = 1000
const HOUR = 3600 * SECOND

/** Giveaways can be rerolled until a month after they ended. */
const cleanGiveaways = () => prisma.giveaway.deleteMany({ where: { endedAt: { lt: new Date(Date.now() - 30 * 24 * HOUR) } } })

export function startSchedule(client: Client) {
  every(5 * SECOND, 'Deleting messages', () => runPendingDeletes(client))
  every(10 * SECOND, 'Ending giveaways', () => runGiveaways(client))
  every(15 * SECOND, 'Auto messages', () => runAutoMessages(client))
  every(60 * SECOND, 'Voice XP', () => earnFromVoice(client))
  every(HOUR, 'Cleaning up', async () => {
    await cleanForms()
    await cleanGiveaways()
  })
  void cleanForms().catch((err) => console.error('Cleaning up failed:', err))
}

/** Doesn't start again while the last run is still going. */
function every(ms: number, name: string, run: () => Promise<unknown>) {
  let busy = false
  setInterval(() => {
    if (busy) return
    busy = true
    void run()
      .catch((err) => console.error(`${name} failed:`, err))
      .finally(() => (busy = false))
  }, ms)
}
