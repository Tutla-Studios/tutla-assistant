import type { Metadata } from 'next'
import { cookies } from 'next/headers'
import { notFound, redirect } from 'next/navigation'
import { Button, PageHeader, Panel } from '@tutla/design'
import { Shell, text } from '@/website/shared/shell'
import { NOINDEX } from '@/lib/site/seo'
import { isDemo } from '@/lib/demo/demo'
import { DEMO_ACCOUNTS, DEMO_COOKIE, GUILD_ID } from '@/lib/demo/data'

export const metadata: Metadata = { title: 'Demo', robots: NOINDEX }

async function be(form: FormData) {
  'use server'
  if (!isDemo()) notFound()
  const as = String(form.get('as'))
  if (!(as in DEMO_ACCOUNTS)) return
  ;(await cookies()).set(DEMO_COOKIE, as, { path: '/', sameSite: 'lax' })
  redirect(`/dashboard/${GUILD_ID}`)
}

/** Only with `npm run dev:demo`: choose who you are in the made-up server. */
export default async function Page() {
  if (!isDemo()) notFound()
  const current = (await cookies()).get(DEMO_COOKIE)?.value ?? 'owner'
  return (
    <Shell narrow>
      <PageHeader title="Demo" description="The bot is off. The dashboard shows a made-up server, Cozy Corner, with sample staff, cases and settings. The sample data is made again each time the demo starts." />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {Object.entries(DEMO_ACCOUNTS).map(([key, a]) => (
          <Panel key={key} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
            <div>
              <strong>{a.name}</strong>
              <p style={{ ...text, margin: '4px 0 0' }}>{a.about}</p>
            </div>
            <form action={be}>
              <input type="hidden" name="as" value={key} />
              <Button type="submit" variant={current === key ? 'accent' : 'ghost'}>{current === key ? 'Open' : 'Be them'}</Button>
            </form>
          </Panel>
        ))}
      </div>
      <p style={{ ...text, marginTop: 16 }}>Saving works and is stored in your local database. Anything that would send to Discord fails, because there is no bot.</p>
    </Shell>
  )
}
