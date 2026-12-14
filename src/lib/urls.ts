/** Server-side only: these read runtime environment variables. */

/** This website. */
export const siteUrl = () => (process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000').replace(/\/$/, '')

/** The Tutla account site, which handles logins and Discord connections. */
export const accountUrl = () => (process.env.TUTLA_ACCOUNT_URL || 'https://account.tutla.net').replace(/\/$/, '')

/** The Tutla devbase: the bugs, ideas and features of every Tutla project. */
export const trackerUrl = () => (process.env.TRACKER_URL || 'https://tracker.tutla.net').replace(/\/$/, '')

/** Starts connecting a Discord account, then comes back to /connect. */
export const connectDiscordUrl = () =>
  `${accountUrl()}/api/connections/connect/discord?returnTo=${encodeURIComponent(`${siteUrl()}/connect`)}`

/** This site's page about everything Premium does, with the link to buy it. */
export const premiumUrl = () => `${siteUrl()}/premium`

/** Where Tutla Assistant Premium and the Tutla plans are sold. */
export const shopUrl = () => (process.env.TUTLA_SHOP_URL || 'https://tutla.net/shop').replace(/\/$/, '')
