/** Links that both the server and the browser need. */
export const GITHUB = 'https://github.com/Tutla-Studios/tutla-assistant'
export const DISCORD = 'https://discord.tutla.net'
export const TOS = 'https://tutla.net/legal'

export function inviteLinks(clientId: string) {
  const inviteAnywhere = `https://discord.com/oauth2/authorize?client_id=${clientId}&integration_type=1&scope=applications.commands`
  const inviteServer = `https://discord.com/oauth2/authorize?client_id=${clientId}&permissions=8&integration_type=0&scope=applications.commands+bot`
  const primaryHref = clientId ? inviteAnywhere : DISCORD
  return { primaryHref, inviteServer }
}
