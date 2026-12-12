/** Server-side only: these read runtime environment variables. */

/** This website. */
export const siteUrl = () => (process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000').replace(/\/$/, '')

/** The Tutla account site, which handles logins and Discord connections. */
export const accountUrl = () => (process.env.TUTLA_ACCOUNT_URL || 'https://account.tutla.net').replace(/\/$/, '')

/** Starts connecting a Discord account, then comes back to /connect. */
export const connectDiscordUrl = () =>
  `${accountUrl()}/api/connections/connect/discord?returnTo=${encodeURIComponent(`${siteUrl()}/connect`)}`

/** Where Tutla Premium is sold. */
export const premiumUrl = () => `${accountUrl()}/dashboard/premium`
