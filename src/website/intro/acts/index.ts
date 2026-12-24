import type { Act } from '@/website/intro/motion'
import { applications } from './applications'
import { giveaways } from './giveaways'
import { hello } from './hello'
import { levels } from './levels'
import { moderation } from './moderation'
import { music } from './music'
import { staff } from './staff'
import { studio } from './studio'
import { tickets } from './tickets'

/** The pages of the intro, in order. */
export const acts: Act[] = [hello, staff, tickets, applications, levels, moderation, giveaways, studio, music]
