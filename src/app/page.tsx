import { connection } from 'next/server'
import Home from './home'

export default async function Page() {
  // Render per request so DISCORD_CLIENT_ID (only set at runtime, e.g. in Docker) is available.
  await connection()
  return <Home clientId={process.env.DISCORD_CLIENT_ID ?? ''} />
}
