// Set a bot admin level (0-4, see AdminLevel in src/bot/utils/checks.ts):
//   npm run bot:admin -- <discord user id> <level>
// Once there is an owner (level 4), they can use /panel edit instead.
import 'dotenv/config'
import pg from 'pg'

const [id, level] = process.argv.slice(2)
if (!/^\d{15,21}$/.test(id ?? '') || !/^[0-4]$/.test(level ?? '')) {
  console.error('Usage: npm run bot:admin -- <discord user id> <level 0-4>')
  process.exit(1)
}
const db = new pg.Client({ connectionString: process.env.DATABASE_URL })
await db.connect()
await db.query(
  `INSERT INTO discord_user (id, "adminLevel", "updatedAt") VALUES ($1, $2, now())
   ON CONFLICT (id) DO UPDATE SET "adminLevel" = $2, "updatedAt" = now()`,
  [id, Number(level)],
)
await db.end()
console.log(`Set the admin level of ${id} to ${level}`)
