'use client'

import { useCallback, useLayoutEffect, useState, type CSSProperties, type ReactNode } from 'react'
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
import {
  IconBan, IconBot, IconChat, IconClock, IconGift, IconLog, IconPointer, IconServer, IconShield, IconSpark, IconStar, IconTerminal, IconTrash,
  IconVariable, NamedIcon,
} from '@/website/shared/icons'
import { ChatScene, EmbedScene, FormScene, LevelScene, MusicScene, StudioScene, TicketScene } from './previews'
import { Intro } from '@/website/intro/intro'
import { COOKIE } from '@/website/intro/cookie'
import { setCovered } from '@/website/live/motion'
import { PageCursors, PauseButton } from '@/website/live/page-cursors'
import { Typed, Words } from '@/website/live/text'
import '@/website/live/live.css'
import type { Guide } from '@/lib/site/guides'
import type { CategoryEntry } from '@/website/commands/catalog'
import type { FeatureSlug } from '@/website/features/list'
import { DISCORD, inviteLinks } from '@/website/shared/links'
import { SiteFooter, SiteNavbar } from '@/website/shared/site'
import { wrap } from '@/website/shared/wrap'


const heading: CSSProperties = {
  fontFamily: 'var(--font-mono)',
  color: '#fff',
  margin: '0 0 28px',
  fontSize: 'var(--fs-h2)',
  fontWeight: 800,
  letterSpacing: 'var(--ls-heading)',
}

const display: CSSProperties = {
  fontFamily: 'var(--font-mono)',
  color: '#fff',
  fontSize: 'clamp(2rem, 4.7vw, 3.4rem)',
  fontWeight: 800,
  lineHeight: 'var(--lh-display)',
  letterSpacing: 'var(--ls-display)',
}

const body: CSSProperties = {
  fontFamily: 'var(--font-mono)',
  color: 'var(--text-body)',
  fontSize: '0.86rem',
  lineHeight: 1.75,
  margin: 0,
}

function Section({ id, eyebrow, title, intro, children }: { id: string; eyebrow: string; title: string; intro?: string; children: ReactNode }) {
  return (
    <section id={id} style={{ padding: '64px 0', ...wrap }}>
      <Reveal>
        <Eyebrow variant="gold" style={{ marginBottom: 8 }}>{eyebrow}</Eyebrow>
      </Reveal>
      <Reveal delay={1}>
        <h2 style={intro ? { ...heading, marginBottom: 12 } : heading}><span data-live="text"><Words text={title} /></span></h2>
        {intro && <p style={{ ...body, maxWidth: '64ch', marginBottom: 28 }}>{intro}</p>}
      </Reveal>
      {children}
    </section>
  )
}

const subheading: CSSProperties = { fontFamily: 'var(--font-mono)', color: '#fff', margin: '0 0 6px', fontSize: '1rem', fontWeight: 700 }

const more: CSSProperties = { color: 'var(--text-gold-soft)' }

const stagger = (i: number) => ((i % 4) + 1) as 1 | 2 | 3 | 4

/** What the headline types. */
const TYPED = ['Tickets.', 'Applications.', 'Levels.', 'Image studio.', 'Music player.', 'Embeds.', 'Giveaways.', 'Moderation.']

// What only this bot does, or does a lot of, comes first. The basics stay out: there is a page with every command.
const SHOWCASE = [
  {
    title: 'Music player',
    slug: 'music',
    desc: 'Songs, albums and playlists in your voice channel, with a queue, loop and shuffle. Everyone listening gets the buttons. 🔮',
    Scene: MusicScene,
  },
  {
    title: 'Image studio',
    slug: 'image-studio',
    desc: 'A whole image editor inside a Discord message. Crop, cut out, deep-fry, caption, layer and undo without leaving the chat. Some tools need 🔮.',
    Scene: StudioScene,
  },
  {
    title: 'Tickets',
    slug: 'tickets',
    desc: 'Members open a private thread or channel from a menu or button. Staff claim it, close it and save the transcript.',
    Scene: TicketScene,
  },
  {
    title: 'Forms and applications',
    slug: 'applications',
    desc: 'Ask questions in a pop-up window or one by one in DMs. Accept in Discord or on the website, and the member gets the role and a DM.',
    Scene: FormScene,
  },
  {
    title: 'Embed editor',
    slug: 'embeds',
    desc: 'Design messages with a live preview, fill in names and numbers with variables, and use them in almost every other feature.',
    Scene: EmbedScene,
  },
  {
    title: 'Levels',
    slug: 'levels',
    desc: 'XP for chatting and for time in voice, with rank cards, a leaderboard, roles as rewards and boosts for the roles you choose.',
    Scene: LevelScene,
  },
]

interface Item { Icon: typeof IconBan; name: string; desc: string; slug?: FeatureSlug }

const MORE: { title: string; items: Item[] }[] = [
  {
    title: 'Moderation',
    items: [
      { Icon: IconTrash, name: 'Auto delete', slug: 'moderation', desc: 'As many rules as you need: swears, odd characters, your own words or a regex, each with its own channels, delay and warning.' },
      { Icon: IconBan, name: 'Autoban', slug: 'moderation', desc: 'Weighs up account age, avatar and name as someone joins, then bans, kicks or times out likely spam accounts.' },
      { Icon: IconLog, name: 'Logging', slug: 'moderation', desc: 'Deleted and edited messages, joins, bans, role changes and more, in the channel you choose.' },
    ],
  },
  {
    title: 'Community',
    items: [
      { Icon: IconGift, name: 'Giveaways', slug: 'giveaways', desc: 'Members enter with a button, with a role if you require one. Winners are drawn on time, and you can reroll.' },
      { Icon: IconStar, name: 'Starboards', desc: 'A channel for the messages with the most reactions, or one message that always shows the top ones.' },
      { Icon: IconPointer, name: 'Reaction roles', slug: 'reaction-roles', desc: 'Members pick roles with buttons, a menu or reactions: any number, or only one at a time.' },
    ],
  },
  {
    title: 'Automation',
    items: [
      { Icon: IconChat, name: 'Autoresponder', desc: 'Answers messages that contain your words or match a regex, with text or a whole embed.' },
      { Icon: IconVariable, name: 'Variables', desc: 'Write ${user.nickname || "friend"} in a message, and everyone reads their own name.' },
      { Icon: IconClock, name: 'Auto messages', desc: 'Posts on repeat, replaces its last one, and waits when the channel is quiet.' },
    ],
  },
]

const FAQ = [
  {
    id: 'free',
    title: 'Is it free?',
    content:
      'Yes. Almost every command is free, and so are the server features. Commands marked 🔮 need Tutla Premium, and so do regex filters in auto delete and autoban. Tutla Assistant is also open source.',
  },
  {
    id: 'setup',
    title: 'How do I set up tickets, forms and the rest?',
    content:
      'Add the bot to your server, then open the Dashboard on this site and sign in with your Tutla account, connected to Discord. You see the servers you manage, and the ones where you are on the team.',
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
  /** Whether to start with the intro. */
  intro: boolean
  clientId: string
  categories: CategoryEntry[]
  highlights: { cmd: string; desc: string; premium: boolean }[]
  commandCount: number
  premiumCommands: string[]
  premiumUrl: string
  guides: Guide[]
}

/** On its own, because it changes with every letter. */
function Headline() {
  const typed = useTypewriter(TYPED)
  return <><span style={{ color: 'var(--text-gold-soft)' }}>{typed}</span><CursorBlink /></>
}

export default function Home({ intro, clientId, categories, highlights, commandCount, premiumCommands, premiumUrl, guides }: HomeProps) {
  useReveal()
  const { primaryHref, inviteServer } = inviteLinks(clientId)
  // `opening` is when the page can be seen, but he is still in front of it. Somebody who comes back with the
  // back button can get a page from before they saw the intro, so look at the cookie again.
  const [introState, setIntroState] = useState<'on' | 'opening' | 'off'>(() => (intro && !(typeof document !== 'undefined' && document.cookie.includes(`${COOKIE}=1`)) ? 'on' : 'off'))
  const covered = introState === 'on'
  const onCovered = useCallback(() => setIntroState('opening'), [])
  const onDone = useCallback(() => setIntroState('off'), [])
  useLayoutEffect(() => {
    setCovered(covered)
    return () => setCovered(false)
  }, [covered])

  return (
    <>
      {introState !== 'off' && <Intro onCovered={onCovered} onDone={onDone} />}
      <div inert={covered} style={{ display: 'contents' }}>
      <SiteNavbar clientId={clientId} />

      <main style={{ flex: 1, position: 'relative', zIndex: 1, paddingTop: 80 }}>
        {/* ── Hero ── */}
        <section id="hero" className="home-hero" style={{ padding: '56px 0 32px', ...wrap }}>
          <div>
          {/* Not in a Reveal: this is the first thing to see, also before the scripts are there. */}
          <h1 style={{ ...display, margin: 0 }}>
            <span style={{ display: 'block', marginBottom: 14, color: 'var(--text-body)', fontSize: 'var(--fs-lead)', fontWeight: 600, letterSpacing: 0, lineHeight: 1.4 }}>Free, open source Discord bot</span>{' '}
            Tutla Assistant.
          </h1>
          {/* The same is in the text below it. */}
          <div aria-hidden style={display}><Headline /></div>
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
            Tickets, applications, levels, moderation, an image editor, a music player and {commandCount} commands in one bot.
            Use it in any chat, or run your whole server with it.
          </p>
          <Reveal delay={3}>
            <div style={{ display: 'flex', gap: 13, flexWrap: 'wrap', marginBottom: 30 }}>
              <Button variant="accent" href={clientId ? inviteServer : DISCORD}>Add to your server</Button>
              {clientId && (
                <Button variant="ghost" href={primaryHref} magnetic={false}>Use it anywhere</Button>
              )}
            </div>
          </Reveal>
          <Reveal delay={4}>
            <div className="live-list" style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <Chip icon={<IconTerminal width={13} height={13} />}>{commandCount} slash commands</Chip>
              <Chip icon={<IconServer width={13} height={13} />}>Set up on the web</Chip>
              <Chip icon={<IconBot width={13} height={13} />}>Works in any server or DM</Chip>
              <Chip icon={<IconShield width={13} height={13} />}>Free &amp; open source</Chip>
            </div>
          </Reveal>
          </div>
          <Reveal delay={2}>
            <ChatScene />
          </Reveal>
        </section>

        {/* ── Main features ── */}
        <Section id="features" eyebrow="What it does" title="See it in action" intro="The buttons are the ones you get in Discord. You set up the server features in a dashboard on this site.">
          <div style={{ display: 'grid', gap: 16, gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 400px), 1fr))' }}>
            {SHOWCASE.map(({ title, slug, desc, Scene }, i) => (
              <Reveal key={title} delay={stagger(i)}>
                <Panel style={{ display: 'flex', flexDirection: 'column', gap: 16, height: '100%' }}>
                  <Scene />
                  <div>
                    <h3 style={subheading}><span data-live="text">{title}</span></h3>
                    <p style={body}>{desc} <a href={`/features/${slug}`} style={more}>More about {title.toLowerCase()}</a></p>
                  </div>
                </Panel>
              </Reveal>
            ))}
          </div>
          <div style={{ display: 'grid', gap: 16, marginTop: 16, gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 290px), 1fr))' }}>
            {MORE.map((group, i) => (
              <Reveal key={group.title} delay={stagger(i)}>
                <Panel style={{ height: '100%' }}>
                  <SectionLabel>{group.title}</SectionLabel>
                  <ul className="live-list" style={{ listStyle: 'none', margin: '16px 0 0', padding: 0, display: 'grid', gap: 16 }}>
                    {group.items.map(({ Icon, name, desc, slug }, n) => (
                      <li key={name} data-live style={{ display: 'flex', gap: 12 }}>
                        <span className="live-float" style={{ flexShrink: 0, alignSelf: 'flex-start', marginTop: 2, color: 'var(--text-gold-soft)', animationDelay: `${(i * 3 + n) * -0.7}s` }}><Icon /></span>
                        <div>
                          <h3 style={{ ...subheading, fontSize: '0.86rem', marginBottom: 2 }}>{slug ? <a href={`/features/${slug}`} style={more}>{name}</a> : name}</h3>
                          <p style={{ ...body, fontSize: '0.8rem', lineHeight: 1.6 }}>{desc}</p>
                        </div>
                      </li>
                    ))}
                  </ul>
                </Panel>
              </Reveal>
            ))}
          </div>
          <div style={{ marginTop: 24 }}>
            <Button variant="accent" href="/dashboard" magnetic={false}>Open the dashboard</Button>
          </div>
        </Section>

        {/* ── Command categories ── */}
        <Section
          id="categories"
          eyebrow="For everyone"
          title={`${commandCount} commands`}
          intro="Most of them also work in DMs, and in servers the bot isn't in."
        >
          <div style={{ display: 'grid', gap: 16, gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 250px), 1fr))' }}>
            {categories.map((c, i) => (
              <Reveal key={c.label} delay={stagger(i)}>
                <div data-live style={{ height: '100%' }}>
                  <FeatureCard icon={<span className="live-float slow" style={{ animationDelay: `${i * -0.8}s` }}><NamedIcon name={c.icon} /></span>} title={c.label} desc={c.description} style={{ height: '100%' }} />
                </div>
              </Reveal>
            ))}
          </div>
        </Section>

        {/* ── Command highlights ── */}
        <Section id="commands" eyebrow="Try these" title="Popular commands">
          <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 280px), 1fr))' }}>
            {highlights.map((h, i) => (
              <Reveal key={h.cmd} delay={stagger(i)}>
                <div data-live style={{ height: '100%' }}>
                  <Panel style={{ display: 'flex', flexDirection: 'column', gap: 8, height: '100%' }}>
                    <Code style={{ alignSelf: 'flex-start', whiteSpace: 'normal', overflowWrap: 'anywhere' }}><Typed text={h.cmd} /></Code>
                    <p style={body}>{h.desc}{h.premium && ' 🔮'}</p>
                  </Panel>
                </div>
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
                  chat. You don&apos;t need to be an admin, even where the bot isn&apos;t a member.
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
                  Everyone in your community can use it, and you get the dashboard: tickets, forms, moderation, levels,
                  roles, giveaways and logging. It also plays music in voice channels.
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
              icon={<span className="live-float"><IconSpark /></span>}
              title="Unlock 🔮 with Tutla Premium"
              desc={`${premiumCommands.map((c) => `/${c}`).join(', ')}, regex filters for moderation, and bigger daily rewards.`}
              action={<Button variant="accent" href={premiumUrl}>Get Tutla Premium</Button>}
            />
          </Reveal>
        </section>

        {/* ── Guides ── */}
        {guides.length > 0 && (
          <Section id="guides" eyebrow="Learn" title="Guides">
            <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 280px), 1fr))' }}>
              {guides.map((g) => (
                <Panel key={g.url} href={g.url} style={{ display: 'block', textDecoration: 'none' }}>
                  <h3 style={subheading}>{g.title}</h3>
                  <p style={body}>{g.summary}</p>
                </Panel>
              ))}
            </div>
            <div style={{ marginTop: 24 }}>
              <Button variant="ghost" href="/guides" magnetic={false}>See all guides</Button>
            </div>
          </Section>
        )}

        {/* ── FAQ ── */}
        <Section id="faq" eyebrow="Questions" title="FAQ">
          <Reveal>
            <Accordion items={FAQ} className="live-list" />
          </Reveal>
        </Section>

        {/* ── Community ── */}
        <section style={{ padding: '32px 0 72px', ...wrap }}>
          <Reveal>
            <CTABanner
              variant="discord"
              icon={<span className="live-float"><IconChat /></span>}
              title="Join the Tutla Discord"
              desc="Get support, suggest features, report bugs and hang out with the community."
              action={<Button variant="accent" href={DISCORD}>Join Discord</Button>}
            />
          </Reveal>
        </section>
        <PageCursors />
      </main>
      <PauseButton />

      <SiteFooter />
      </div>
    </>
  )
}
