/** What the giveaways system stores. Also used in the browser, so nothing here may import the bot. */

export interface GiveawayEntryView {
  id: number
  prize: string
  channelId: string
  winners: number
  entries: number
  hostName: string
  endsAt: string
  endedAt: string | null
  winnerNames: string[]
  url: string | null
}
