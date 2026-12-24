/** Music settings, for the dashboard too. Nothing here may import the bot. */

export interface MusicRules {
  djRoleIds: string[]
  /** "off": everyone controls. "controls": only DJs skip, stop and change the queue. "all": only DJs also play. */
  djMode: 'off' | 'controls' | 'all'
  ownSkip: boolean
  maxPerUser: number
  maxMinutes: number
}

export interface MusicBlockView {
  id: number
  kind: 'user' | 'song' | 'word'
  value: string
  label: string
  reason: string
  byId: string | null
  createdAt: string
}

export interface MusicData {
  rules: MusicRules
  blocks: MusicBlockView[]
}
