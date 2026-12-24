/** The pages about features. Also used in the browser, for the links to them. What is on the pages is in ./content.ts. */
export const FEATURES = [
  { slug: 'staff-management', name: 'Staff management', title: 'Discord Staff Management Bot' },
  { slug: 'tickets', name: 'Tickets', title: 'Discord Ticket Bot' },
  { slug: 'applications', name: 'Applications', title: 'Discord Application Bot' },
  { slug: 'levels', name: 'Levels', title: 'Discord Leveling Bot' },
  { slug: 'moderation', name: 'Moderation', title: 'Discord Moderation Bot' },
  { slug: 'reaction-roles', name: 'Reaction roles', title: 'Discord Reaction Roles' },
  { slug: 'giveaways', name: 'Giveaways', title: 'Discord Giveaway Bot' },
  { slug: 'embeds', name: 'Embeds', title: 'Discord Embed Builder' },
  { slug: 'image-studio', name: 'Image studio', title: 'Discord Image Editor' },
  { slug: 'music', name: 'Music', title: 'Discord Music Bot' },
] as const

export type FeatureSlug = (typeof FEATURES)[number]['slug']
