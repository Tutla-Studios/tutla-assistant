import { Badge } from './applications'
import { Trophy } from './giveaways'
import { Coin, Crown } from './levels'
import { Shield } from './moderation'
import { Record } from './music'
import { Palette } from './studio'
import { Ticket } from './tickets'

/** One thing of every act, for the end. */
export const bag = [
  { id: 'ticket', art: <Ticket label="Support" /> }, { id: 'crown', art: <Crown /> }, { id: 'shield', art: <g transform="scale(.7)"><Shield /></g> }, { id: 'trophy', art: <Trophy /> },
  { id: 'badge', art: <Badge /> }, { id: 'palette', art: <Palette /> }, { id: 'coin', art: <Coin /> }, { id: 'record', art: <g transform="scale(.6)"><Record /></g> },
]
