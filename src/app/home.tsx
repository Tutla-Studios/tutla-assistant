'use client'

import type { CSSProperties, ReactNode } from 'react'
import {
  Button,
  Chip,
  Code,
  Eyebrow,
  FeatureCard,
  Panel,
  SectionLabel,
  Accordion,
  CTABanner,
} from '@tutla/design'
import { useReveal, useTypewriter, Reveal, CursorBlink } from '@tutla/design/animations'
import { IconBot, IconChat, IconShield, IconSpark, IconTerminal, NamedIcon } from './icons'
import type { CategoryEntry } from './commands/catalog'
import { DISCORD, SiteFooter, SiteNavbar, inviteLinks } from './site'
import { wrap } from './wrap'


const heading: CSSProperties = {
  fontFamily: 'var(--font-mono)',
  color: '#fff',
  margin: '0 0 28px',
  fontSize: 'var(--fs-h2)',
  fontWeight: 800,
  letterSpacing: 'var(--ls-heading)',
}

const body: CSSProperties = {
  fontFamily: 'var(--font-mono)',
  color: 'var(--text-body)',
  fontSize: '0.86rem',
  lineHeight: 1.75,
  margin: 0,
}

function Section({ id, eyebrow, title, children }: { id: string; eyebrow: string; title: string; children: ReactNode }) {
  return (
    <section id={id} style={{ padding: '64px 0', ...wrap }}>
      <Reveal>
        <Eyebrow variant="gold" style={{ marginBottom: 8 }}>{eyebrow}</Eyebrow>
      </Reveal>
      <Reveal delay={1}>
        <h2 style={heading}>{title}</h2>
      </Reveal>
      {children}
    </section>
  )
}

const stagger = (i: number) => ((i % 4) + 1) as 1 | 2 | 3 | 4

const FAQ = [
  {
    id: 'free',
    title: 'Is it free?',
    content:
      'Yes — almost every command is free. A handful of commands marked 🔮 need Tutla Premium. Tutla Assistant is also free & open source.',
  },
  {
    id: 'anywhere',
    title: 'What does "use it anywhere" mean?',
    content:
      "Add it to your Discord account instead of a server, and its commands work in any server, DM or group chat — even ones the bot isn't in.",
  },
  {
    id: 'terms',
    title: 'Why am I asked to accept terms the first time?',
    content: 'New users accept the terms at tutla.net/legal once before their first command. After that, you will never see it again.',
  },
  {
    id: 'account',
    title: 'Why do some commands ask for a Tutla account?',
    content:
      'Commands that hold something of yours, like coins or Tutla Premium, need one. Run /connect once to link your Discord account. The same account opens the server dashboard on this site.',
  },
  {
    id: 'help',
    title: 'How do I see every command?',
    content: 'Browse the Commands page on this site, or run /help in any channel — it pages through every command, and /help command:<name> explains one.',
  },
]

export interface HomeProps {
  clientId: string
  categories: CategoryEntry[]
  highlights: { cmd: string; desc: string; premium: boolean }[]
  commandCount: number
  premiumCommands: string[]
  premiumUrl: string
}

export default function Home({ clientId, categories, highlights, commandCount, premiumCommands, premiumUrl }: HomeProps) {
  useReveal()
  const typed = useTypewriter(categories.slice(0, 7).map((c) => `${c.label}.`))

  const { primaryHref, inviteServer } = inviteLinks(clientId)

  return (
    <>
      <SiteNavbar clientId={clientId} />

      <main style={{ flex: 1, position: 'relative', zIndex: 1, paddingTop: 80 }}>
        {/* ── Hero ── */}
        <section id="hero" style={{ padding: '72px 0 32px', ...wrap }}>
          <Reveal delay={1}>
            <h1
              style={{
                fontFamily: 'var(--font-mono)',
                color: '#fff',
                margin: 0,
                fontSize: 'var(--fs-hero)',
                fontWeight: 800,
                lineHeight: 'var(--lh-display)',
                letterSpacing: 'var(--ls-display)',
              }}
            >
              Tutla Assistant.
              <br />
              <span style={{ color: 'var(--text-gold-soft)' }}>{typed}</span>
              <CursorBlink />
            </h1>
          </Reveal>
          <Reveal delay={2}>
            <p
              style={{
                fontFamily: 'var(--font-mono)',
                color: 'var(--text-body)',
                maxWidth: '56ch',
                margin: '22px 0 34px',
                fontSize: 'var(--fs-lead)',
                lineHeight: 'var(--lh-relaxed)',
              }}
            >
              One bot packed with QOL and helpful commands: tools, image editing, AI, games, an economy and
              server management. Run <Code>/help</Code> in any channel to see them all.
            </p>
          </Reveal>
          <Reveal delay={3}>
            <div style={{ display: 'flex', gap: 13, flexWrap: 'wrap', marginBottom: 30 }}>
              <Button variant="accent" href={primaryHref}>Use it anywhere</Button>
              {clientId && (
                <Button variant="ghost" href={inviteServer} magnetic={false}>Add to your server</Button>
              )}
            </div>
          </Reveal>
          <Reveal delay={4}>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <Chip icon={<IconTerminal width={13} height={13} />}>{commandCount} slash commands</Chip>
              <Chip icon={<IconBot width={13} height={13} />}>Works in any server or DM</Chip>
              <Chip icon={<IconShield width={13} height={13} />}>Free &amp; open source</Chip>
            </div>
          </Reveal>
        </section>

        {/* ── Features ── */}
        <Section id="features" eyebrow="What it does" title="Features">
          <div style={{ display: 'grid', gap: 16, gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 250px), 1fr))' }}>
            {categories.map((c, i) => (
              <Reveal key={c.label} delay={stagger(i)}>
                <FeatureCard icon={<NamedIcon name={c.icon} />} title={c.label} desc={c.description} />
              </Reveal>
            ))}
          </div>
        </Section>

        {/* ── Command highlights ── */}
        <Section id="commands" eyebrow="Try these" title="Popular commands">
          <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 280px), 1fr))' }}>
            {highlights.map((h, i) => (
              <Reveal key={h.cmd} delay={stagger(i)}>
                <Panel style={{ display: 'flex', flexDirection: 'column', gap: 8, height: '100%' }}>
                  <Code style={{ alignSelf: 'flex-start', whiteSpace: 'normal', overflowWrap: 'anywhere' }}>{h.cmd}</Code>
                  <p style={body}>{h.desc}{h.premium && ' 🔮'}</p>
                </Panel>
              </Reveal>
            ))}
          </div>
          <div style={{ marginTop: 24 }}>
            <Button variant="ghost" href="/commands" magnetic={false}>See all commands</Button>
          </div>
        </Section>

        {/* ── Add ── */}
        <Section id="add" eyebrow="Get it" title="Two ways to add it">
          <div style={{ display: 'grid', gap: 16, gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))' }}>
            <Reveal>
              <Panel style={{ display: 'flex', flexDirection: 'column', gap: 14, height: '100%' }}>
                <SectionLabel>Use it anywhere</SectionLabel>
                <p style={{ ...body, flex: 1 }}>
                  Add Tutla Assistant to your Discord account and use its commands in every server, DM and group
                  chat — no admin needed, even where the bot isn&apos;t a member.
                </p>
                <div>
                  <Button variant="accent" href={primaryHref}>Add to my account</Button>
                </div>
              </Panel>
            </Reveal>
            <Reveal delay={1}>
              <Panel style={{ display: 'flex', flexDirection: 'column', gap: 14, height: '100%' }}>
                <SectionLabel>Add it to your server</SectionLabel>
                <p style={{ ...body, flex: 1 }}>
                  Bring it to your community for everyone to use, plus moderation, channel creation, music in voice
                  channels, leaderboards and the Tutla feed.
                </p>
                <div>
                  <Button variant="ghost" href={clientId ? inviteServer : DISCORD} magnetic={false}>Add to a server</Button>
                </div>
              </Panel>
            </Reveal>
          </div>
        </Section>

        {/* ── Premium ── */}
        <section style={{ padding: '32px 0', ...wrap }}>
          <Reveal>
            <CTABanner
              icon={<IconSpark />}
              title="Unlock 🔮 with Tutla Premium"
              desc={`${premiumCommands.map((c) => `/${c}`).join(', ')}, and bigger daily rewards.`}
              action={<Button variant="accent" href={premiumUrl}>Get Tutla Premium</Button>}
            />
          </Reveal>
        </section>

        {/* ── FAQ ── */}
        <Section id="faq" eyebrow="Questions" title="FAQ">
          <Reveal>
            <Accordion items={FAQ} />
          </Reveal>
        </Section>

        {/* ── Community ── */}
        <section style={{ padding: '32px 0 72px', ...wrap }}>
          <Reveal>
            <CTABanner
              variant="discord"
              icon={<IconChat />}
              title="Join the Tutla Discord"
              desc="Get support, suggest features, report bugs and hang out with the community."
              action={<Button variant="accent" href={DISCORD}>Join Discord</Button>}
            />
          </Reveal>
        </section>
      </main>

      <SiteFooter />
    </>
  )
}
