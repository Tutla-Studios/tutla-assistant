'use client'

import type { ReactNode } from 'react'
import type { MessageSpec } from '@/lib/messages/message-spec'
import type { SubmissionEntry } from '@/systems/forms/types'
import type { GiveawayEntryView } from '@/systems/giveaways/types'
import type { GreetingKind } from '@/systems/greetings/types'
import type { LeaderboardEntry } from '@/systems/levels/types'
import type { ServerConfig } from '@/systems/shared/config'
import type { ModData } from '@/systems/moderation/types'
import type { MusicData } from '@/systems/music/types'
import type { SupportTopicView } from '@/systems/support/types'
import type { StaffData } from '@/systems/staff/types'
import { type Option, text } from './ui'

export interface FeatureProps {
  serverId: string
  config: ServerConfig
  embeds: { id: number; name: string; message: MessageSpec }[]
  /** Channels the bot can post in, all channels and categories, and roles it can give. */
  channels: Option[]
  allChannels: Option[]
  roles: Option[]
  emojis: Option[]
  categories: Option[]
  /** Every role, also the ones the bot can't give. */
  allRoles: Option[]
  submissions: SubmissionEntry[]
  giveaways: GiveawayEntryView[]
  leaderboard: { rows: LeaderboardEntry[]; total: number }
  premium: boolean
  /** Can manage the Discord server, instead of only being on its team. */
  admin: boolean
  viewerDiscordId: string | null
  defaults: {
    greetings: Record<GreetingKind, MessageSpec>
    starboards: Record<'board' | 'log', MessageSpec>
    entry: string
  }
  /** What some variables really are in this server, for previews. */
  values: Record<string, string>
  staff: StaffData
  moderation: ModData
  music: MusicData
  support: SupportTopicView[]
}

export const Intro = ({ children }: { children: ReactNode }) => <p style={{ ...text, maxWidth: '75ch' }}>{children}</p>

/** For the form of one item in a list. `item` is null for a new one. */
export type FormProps<T> = FeatureProps & { item: T | null; close: () => void }
