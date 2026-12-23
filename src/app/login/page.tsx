import type { Metadata } from 'next'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { Button, Note, PageHeader, Panel } from '@tutla/design'
import { auth } from '@/lib/account/auth'
import { safeNext, sessionAccountId } from '@/lib/account/viewer'
import { Shell, text } from '@/website/shared/shell'
import { NOINDEX } from '@/lib/site/seo'

export const metadata: Metadata = { title: 'Sign in', robots: NOINDEX }

async function signIn(form: FormData) {
  'use server'
  const { url } = await auth.api.signInSocial({
    body: { provider: 'tutla', callbackURL: safeNext(form.get('next')), errorCallbackURL: '/login' },
    headers: await headers(),
  })
  redirect(url ?? '/login?error=unavailable')
}

export default async function Page({ searchParams }: PageProps<'/login'>) {
  const params = await searchParams
  const next = safeNext(params.next)
  if (await sessionAccountId()) redirect(next)

  return (
    <Shell narrow>
      <PageHeader title="Sign in" description="Use your Tutla account to manage Tutla Assistant in your servers." />
      {params.reason === 'disconnected' && (
        <Note tone="warning" style={{ marginBottom: 16 }}>
          You were signed out because your Discord account is no longer connected to your Tutla account. You can sign in
          again and reconnect it.
        </Note>
      )}
      {typeof params.error === 'string' && (
        <Note tone="error" style={{ marginBottom: 16 }}>Signing in didn&apos;t work. Please try again.</Note>
      )}
      <Panel style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        <p style={text}>You&apos;ll go to account.tutla.net to sign in or create an account, then come straight back.</p>
        <form action={signIn}>
          <input type="hidden" name="next" value={next} />
          <Button type="submit">Sign in with Tutla</Button>
        </form>
      </Panel>
    </Shell>
  )
}
