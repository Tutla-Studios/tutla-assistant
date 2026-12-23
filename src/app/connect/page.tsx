import type { Metadata } from 'next'
import { Avatar, Button, Note, PageHeader, Panel } from '@tutla/design'
import { requireViewer } from '@/lib/account/viewer'
import { accountUrl, connectDiscordUrl } from '@/lib/site/urls'
import { Shell, text } from '@/website/shared/shell'
import { NOINDEX } from '@/lib/site/seo'

export const metadata: Metadata = { title: 'Connect Discord', robots: NOINDEX }

/** Where /connect in Discord sends people. Also where the account site returns them afterwards. */
export default async function Page({ searchParams }: PageProps<'/connect'>) {
  const params = await searchParams
  // The Discord account that ran /connect, to notice when a different one is connected.
  const expected = typeof params.discord === 'string' && /^\d{15,21}$/.test(params.discord) ? params.discord : null
  const viewer = await requireViewer(expected ? `/connect?discord=${expected}` : '/connect', true)
  const { discord } = viewer
  const mismatch = !!discord && !!expected && discord.id !== expected

  return (
    <Shell narrow>
      <PageHeader title="Connect Discord" description={`Signed in to Tutla as @${viewer.username}`} />
      {typeof params.error === 'string' && (
        <Note tone="error" style={{ marginBottom: 16 }}>Connecting Discord didn&apos;t work. Please try again.</Note>
      )}
      <Panel style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        {discord ? (
          <>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <Avatar name={discord.username ?? 'Discord'} src={discord.avatarUrl} size={44} />
              <div>
                <div style={{ fontWeight: 800, color: 'var(--text-strong)' }}>@{discord.username ?? discord.id}</div>
                <div style={{ ...text, fontSize: '0.76rem' }}>{mismatch ? 'Connected, but not the account you came from' : 'Connected'}</div>
              </div>
            </div>
            <p style={text}>
              {mismatch
                ? 'You ran /connect from a different Discord account. A Tutla account can have one Discord account: reconnect to switch to the other one.'
                : 'All done. Go back to Discord and run your command again.'}
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
              {mismatch && <Button href={connectDiscordUrl()}>Switch Discord account</Button>}
              <Button href="/dashboard" variant={mismatch ? 'ghost' : 'accent'}>Open dashboard</Button>
              <Button href={`${accountUrl()}/dashboard/connections`} variant="ghost" magnetic={false}>Manage connections</Button>
            </div>
          </>
        ) : (
          <>
            <p style={text}>
              Your Tutla account has no Discord account yet. Connect the one you use Tutla Assistant with. It shares your
              profile and the list of servers you are in.
            </p>
            <div><Button href={connectDiscordUrl()}>Connect Discord</Button></div>
          </>
        )}
      </Panel>
    </Shell>
  )
}
