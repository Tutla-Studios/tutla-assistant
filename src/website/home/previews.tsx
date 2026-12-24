'use client'

import type { ReactNode } from 'react'
import { PEOPLE, type Person } from '@/website/live/motion'
import { Scene, type Step } from '@/website/live/scene'
import { Typed } from '@/website/live/text'

// The features as they look in Discord, being used. The buttons and texts are the ones the bot has.

type Tone = 'grey' | 'blue' | 'green' | 'red'
type Who = Person | 'Tutla Assistant'

const Press = ({ t, tone = 'grey', off, children }: { t?: string; tone?: Tone; off?: boolean; children: ReactNode }) => (
  <span data-t={t} className={`live-btn ${tone} ${off ? 'off' : ''}`}>{children}</span>
)

const Avatar = ({ who, size = 28, talking }: { who: Who; size?: number; talking?: boolean }) => (
  <span className={`live-avatar ${talking ? 'live-talking' : ''}`} style={{ width: size, height: size, fontSize: size * 0.45, background: who === 'Tutla Assistant' ? 'var(--tan-400)' : PEOPLE[who] }}>{who[0]}</span>
)

function Message({ who, children }: { who: Who; children: ReactNode }) {
  const bot = who === 'Tutla Assistant'
  return (
    <div className="live-msg live-pop">
      <Avatar who={who} />
      <div>
        <div>
          <span style={{ fontWeight: 700, color: bot ? 'var(--tan-300)' : PEOPLE[who as Person] }}>{who}</span>
          {bot && <span style={{ marginLeft: 6, padding: '0 4px', borderRadius: 3, background: '#3f4468', color: '#e6e4ee', fontSize: '0.56rem', fontWeight: 700 }}>APP</span>}
        </div>
        <div style={{ color: 'var(--text-primary)' }}>{children}</div>
      </div>
    </div>
  )
}

const Title = ({ children }: { children: ReactNode }) => <div><strong style={{ fontSize: '0.8rem' }}>{children}</strong></div>
const Mention = ({ who }: { who: string }) => <span style={{ color: 'var(--tan-300)' }}>@{who}</span>
const Head = ({ children }: { children: ReactNode }) => <div style={{ color: 'var(--text-muted)', fontWeight: 700, fontSize: '0.68rem' }}>{children}</div>

/** The message box of a chat. Whoever is writing has their text in it. */
function Box({ channel, writing }: { channel: string; writing: string | null }) {
  return (
    <div data-t="box" className="live-field" style={{ padding: '7px 11px' }}>
      {writing ? <span style={{ color: '#fff' }}><Typed key={writing} text={writing} speed={34} /></span> : <span style={{ color: 'var(--text-muted)' }}>Message {channel}</span>}
    </div>
  )
}

// ── the chat at the top of the page ──────────────────────────────────────────

interface Chat { sent: number; writing: string | null; entries: number; stars: number }
const CHAT: Chat = { sent: 1, writing: null, entries: 11, stars: 0 }
const CHAT_STEPS: Step<Chat>[] = [
  { who: 'Juno', to: 'box', set: { writing: '/giveaway start 3h 1 Nitro' }, ms: 1300 },
  { set: { writing: null, sent: 2 }, ms: 500 },
  { who: 'Kit', to: 'enter', set: { entries: 12 }, ms: 900 },
  { who: 'Maple', to: 'enter', set: { entries: 13 }, ms: 900 },
  { who: 'Kit', to: 'box', set: { writing: '/player play night bus' }, ms: 1200 },
  { set: { writing: null, sent: 3 }, ms: 900 },
  { who: 'Juno', to: 'box', set: { writing: 'this bot does everything' }, ms: 1200 },
  { set: { writing: null, sent: 4, stars: 1 }, ms: 600 },
  { who: 'Maple', to: 'star', set: { stars: 2 }, ms: 400 },
  { who: 'Kit', to: 'star', set: { stars: 3 }, ms: 700 },
  { set: { sent: 5 }, ms: 3000 },
]

export function ChatScene() {
  return (
    <Scene label="A Discord chat: Juno starts a giveaway, Kit and Maple enter it, Kit plays a song, and a message with three stars goes to the starboard" start={CHAT} steps={CHAT_STEPS} height={430} tall={430} className="chat">
      {(s) => (
        <>
          <Message who="Kit">the new studio thing is so good</Message>
          <Message who="Juno">made my icon with it 🐈</Message>
          {s.sent >= 1 && <Message who="Maple">movie night at 8, who is in?</Message>}
          {s.sent >= 2 && (
            <Message who="Tutla Assistant">
              🎉 <strong>Giveaway</strong> 🎉
              <div className="live-embed" style={{ margin: '4px 0 7px', color: 'var(--text-body)' }}>
                <Title>Nitro</Title>
                Ends: in 3 hours<br />Hosted by: <Mention who="Juno" /><br />Winners: 1
              </div>
              <Press t="enter" tone="blue">🎉 <span key={s.entries} className="live-pop">{s.entries}</span></Press>
            </Message>
          )}
          {s.sent >= 3 && <Message who="Tutla Assistant">Playing <strong>Night Bus</strong> (3:12) in 🔊 Lounge</Message>}
          {s.sent >= 4 && (
            <Message who="Juno">
              this bot does everything
              <div style={{ marginTop: 4 }}><Press t="star">⭐ <span key={s.stars} className="live-pop">{s.stars}</span></Press></div>
            </Message>
          )}
          {s.sent >= 5 && <Message who="Tutla Assistant">⭐ <strong>3</strong> · Juno&apos;s message is on <span style={{ color: 'var(--tan-300)' }}>#starboard</span></Message>}
          <Box channel="#general" writing={s.writing} />
          {/* On top of the messages that scroll away. */}
          <div style={{ position: 'absolute', inset: '0 0 auto', zIndex: 2, display: 'flex', alignItems: 'center', gap: 8, padding: '9px 14px', background: '#14100a', borderBottom: '1px solid var(--border-1)' }}>
            <strong># general</strong>
            <span style={{ marginLeft: 'auto', color: 'var(--text-muted)' }}>{s.writing ? <span className="live-dots"><i /><i /><i /> typing</span> : '● 3 online'}</span>
          </div>
        </>
      )}
    </Scene>
  )
}

// ── music ────────────────────────────────────────────────────────────────────

const SONGS = [
  { title: 'Night Bus', artist: 'Paper Lanterns', length: '3:12', by: 'Kit', cover: 'linear-gradient(135deg, #3a2c3f, #8d5348)' },
  { title: 'Slow Orbit', artist: 'Halfmoon Club', length: '4:05', by: 'Maple', cover: 'linear-gradient(135deg, #2b4340, #8a9b74)' },
  { title: 'Salt & Static', artist: 'The Low Tides', length: '2:48', by: 'Juno', cover: 'linear-gradient(135deg, #5f442f, #cdb17f)' },
]
interface Music { song: number; paused: boolean; loop: 'off' | 'track' }
const MUSIC: Music = { song: 0, paused: false, loop: 'off' }
const MUSIC_STEPS: Step<Music>[] = [
  { who: 'Maple', to: 'skip', set: { song: 1 }, ms: 2000 },
  { who: 'Kit', to: 'toggle', set: { paused: true }, ms: 1600 },
  { who: 'Kit', to: 'toggle', set: { paused: false }, ms: 1600 },
  { who: 'Juno', to: 'loop', set: { loop: 'track' }, ms: 2600 },
]

export function MusicScene() {
  return (
    <Scene label="The music player in Discord: Maple skips to the next song, Kit pauses and resumes it, and Juno puts it on repeat" start={MUSIC} steps={MUSIC_STEPS} height={290} tall={320}>
      {(s) => {
        const song = SONGS[s.song]
        const next = SONGS[s.song + 1]
        return (
          <>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span>🔊 Lounge</span>
              <span style={{ display: 'flex', gap: 7, marginLeft: 'auto' }}>
                <Avatar who="Tutla Assistant" size={22} talking={!s.paused} />
                {(['Maple', 'Kit', 'Juno'] as const).map((who) => <Avatar key={who} who={who} size={22} />)}
              </span>
            </div>
            <div className="live-embed">
              <div style={{ display: 'flex', gap: 12 }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <Head>{s.paused ? 'Paused' : 'Now playing'}</Head>
                  <div key={s.song} className="live-pop">
                    <strong style={{ fontSize: '0.95rem' }}>{song.title}</strong>
                    <div>{song.artist}</div>
                  </div>
                </div>
                <div key={s.song} className="live-pop" style={{ width: 68, height: 68, borderRadius: 7, background: song.cover, display: 'grid', placeItems: 'center' }}>
                  <div className={`live-bars ${s.paused ? 'off' : ''}`}>{[0, 0.35, 0.15, 0.5, 0.25].map((delay) => <i key={delay} style={{ animationDelay: `-${delay * 2}s`, animationDuration: `${0.6 + delay}s` }} />)}</div>
                </div>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', columnGap: 22, rowGap: 4, marginTop: 8 }}>
                <div><Head>Length</Head>{song.length}</div>
                <div><Head>Requested by</Head><Mention who={song.by} /></div>
                <div><Head>Up next</Head>{next.title}</div>
              </div>
            </div>
            <div className="live-row">
              <Press t="toggle">{s.paused ? 'Resume' : 'Pause'}</Press>
              <Press t="skip">Skip</Press>
              <Press t="loop">Loop: {s.loop}</Press>
              <Press tone="red">Stop</Press>
            </div>
          </>
        )
      }}
    </Scene>
  )
}

// ── image studio ────────────────────────────────────────────────────────────────

const SECTIONS = {
  Edit: ['Crop', 'Resize', 'Rotate', 'Flip', 'Adjust', '🔮 Remove background'],
  Effects: ['Blur', 'Pixelate', 'Deep-fry', 'Sharpen', 'Sepia', 'Vignette'],
  Add: ['Caption', 'Meme text', 'Watermark', 'Shape', 'Border', 'Shadow'],
}
interface Edit { section: keyof typeof SECTIONS; open: boolean; fried: boolean; cut: boolean; caption: boolean }
const EDIT: Edit = { section: 'Effects', open: false, fried: false, cut: false, caption: false }
const EDIT_STEPS: Step<Edit>[] = [
  { who: 'Juno', to: 'Deep-fry', set: { fried: true }, ms: 900 },
  { who: 'Kit', to: 'picture', click: false, ms: 1300 },
  { who: 'Juno', to: 'undo', set: { fried: false }, ms: 800 },
  { who: 'Juno', to: 'section', set: { open: true }, ms: 500 },
  { who: 'Juno', to: 'Edit', set: { section: 'Edit', open: false }, ms: 600 },
  { who: 'Juno', to: '🔮 Remove background', set: { cut: true }, ms: 1600 },
  { who: 'Juno', to: 'section', set: { open: true }, ms: 500 },
  { who: 'Juno', to: 'Add', set: { section: 'Add', open: false }, ms: 600 },
  { who: 'Juno', to: 'Caption', set: { caption: true }, ms: 1500 },
  { who: 'Kit', to: 'picture', click: false, ms: 2200 },
]

const Cat = ({ cut }: { cut: boolean }) => (
  <svg viewBox="0 0 200 110" width="100%" height="100%" preserveAspectRatio="xMidYMid slice" style={{ display: 'block' }}>
    <g style={{ opacity: cut ? 0 : 1, transition: 'opacity .7s' }}>
      <rect width="200" height="110" fill="#f2a65a" />
      <rect width="200" height="45" fill="#d1495b" opacity=".55" />
      <circle cx="150" cy="48" r="17" fill="#ffe3a3" />
      <path d="M0 80 40 45 75 78 118 40 165 80 200 58V110H0Z" fill="#5b3a63" />
      <path d="M0 92q50-16 100-4t100-6v30H0Z" fill="#2d4a3e" />
    </g>
    <g fill="#2a211c">
      <path d="M60 110q-2-34 14-42l-3-27 15 11h20l15-11-3 27q16 8 14 42Z" />
      <path d="M132 108q22-4 16-26" fill="none" stroke="#2a211c" strokeWidth="7" strokeLinecap="round" />
    </g>
    <circle cx="87" cy="65" r="4.5" fill="#ffd75e" /><circle cx="105" cy="65" r="4.5" fill="#ffd75e" />
    <circle cx="87" cy="65" r="1.8" /><circle cx="105" cy="65" r="1.8" />
    <path d="m93 73 3 3 3-3Z" fill="#f58fb0" />
    <path d="M60 110q-2-34 14-42l-3-27 15 11h20l15-11-3 27q16 8 14 42" fill="none" stroke="#f4efe0" strokeWidth="1.4" style={{ opacity: cut ? 0.9 : 0, transition: 'opacity .7s' }} />
  </svg>
)

export function StudioScene() {
  return (
    <Scene label="The image studio in Discord: Juno deep-fries a picture of a cat, undoes it, removes the background and adds a caption" start={EDIT} steps={EDIT_STEPS} height={290} tall={372}>
      {(s) => (
        <>
          <div
            data-t="picture"
            style={{
              alignSelf: 'flex-start', display: 'flex', flexDirection: 'column', width: 300, maxWidth: '100%', height: 126, borderRadius: 7, overflow: 'hidden',
              background: 'repeating-conic-gradient(#2b261d 0 25%, #1d1912 0 50%) 0 0 / 14px 14px',
              filter: s.fried ? 'saturate(3.4) contrast(1.9) brightness(1.15)' : 'saturate(1) contrast(1) brightness(1)', transition: 'filter .5s',
            }}
          >
            <div style={{ height: s.caption ? 27 : 0, background: '#fff', color: '#000', fontWeight: 800, textAlign: 'center', lineHeight: '27px', overflow: 'hidden', transition: 'height .4s var(--ease-spring)' }}>monday, 8 am</div>
            <div style={{ flex: 1, minHeight: 0 }}><Cat cut={s.cut} /></div>
          </div>
          <div data-t="section" className="live-field" style={{ position: 'relative', display: 'flex', justifyContent: 'space-between', color: 'var(--text-primary)' }}>
            <span key={s.section} className="live-pop">{s.section}</span><span>▾</span>
            {s.open && <div className="live-menu live-pop">{Object.keys(SECTIONS).map((name) => <div key={name} data-t={name}>{name}</div>)}</div>}
          </div>
          <div key={s.section} className="live-row live-pop">{SECTIONS[s.section].map((name) => <Press key={name} t={name} tone="blue">{name}</Press>)}</div>
          <div className="live-row">
            <Press t="undo" off={!s.fried && !s.cut}>Undo</Press>
            <Press off={!s.fried && !s.cut}>Start over</Press>
            <Press tone="green">Done</Press>
          </div>
        </>
      )}
    </Scene>
  )
}

// ── tickets ──────────────────────────────────────────────────────────────────

const TOPICS = [['🛠️', 'Support', 'Something is broken'], ['🚩', 'Report', 'Only staff can see it'], ['🤝', 'Partnership', 'Work with us']]
interface Ticket { open: boolean; inside: boolean; asked: boolean; claimed: boolean; closed: boolean }
const TICKET: Ticket = { open: false, inside: false, asked: false, claimed: false, closed: false }
const TICKET_STEPS: Step<Ticket>[] = [
  { who: 'Maple', to: 'menu', set: { open: true }, ms: 600 },
  { who: 'Maple', to: 'Support', set: { open: false, inside: true }, ms: 1200 },
  { set: { asked: true }, ms: 900 },
  { who: 'Juno', to: 'claim', set: { claimed: true }, ms: 1900 },
  { who: 'Juno', to: 'close', set: { closed: true }, ms: 1300 },
  { who: 'Juno', to: 'transcript', ms: 2200 },
]

export function TicketScene() {
  return (
    <Scene label="A ticket in Discord: Maple opens one from a menu, Juno claims it, closes it and saves the transcript" start={TICKET} steps={TICKET_STEPS} still={{ closed: false }} height={290} tall={350}>
      {(s) => !s.inside ? (
        <>
          <Head># help</Head>
          <div className="live-embed"><Title>Need help?</Title>Choose what it is about, and we&apos;ll open a private ticket for you.</div>
          <div data-t="menu" className="live-field" style={{ position: 'relative', display: 'flex', justifyContent: 'space-between', marginBottom: 96 }}>
            <span>Open a ticket</span><span>▾</span>
            {s.open && (
              <div className="live-menu live-pop">
                {TOPICS.map(([emoji, name, hint]) => <div key={name} data-t={name}>{emoji} <span style={{ color: 'var(--text-primary)' }}>{name}</span> · {hint}</div>)}
              </div>
            )}
          </div>
        </>
      ) : (
        <>
          <div className="live-pop"><Head>🔒 support-maple</Head></div>
          <Message who="Tutla Assistant">
            Hi <Mention who="Maple" />, what can we do for you?
            {!s.closed && (
              <div className="live-row" style={{ marginTop: 7 }}>
                <Press t="close" tone="red">Close</Press>
                <Press t="claim" tone="green" off={s.claimed}>{s.claimed ? 'Claimed by Juno' : 'Claim'}</Press>
                <Press>Transcript</Press>
              </div>
            )}
          </Message>
          {s.asked && <Message who="Maple">I can&apos;t see the art channel</Message>}
          {s.claimed && !s.closed && <Message who="Tutla Assistant"><div className="live-embed"><Mention who="Juno" /> is taking care of this ticket.</div></Message>}
          {s.closed && (
            <Message who="Tutla Assistant">
              <div className="live-embed" style={{ marginBottom: 7 }}><Title>Ticket closed</Title>Closed by <Mention who="Juno" />.</div>
              <div className="live-row">
                <Press tone="green">Reopen</Press>
                <Press t="transcript">Transcript</Press>
                <Press tone="red">Delete</Press>
              </div>
            </Message>
          )}
        </>
      )}
    </Scene>
  )
}

// ── forms ────────────────────────────────────────────────────────────────────

interface Form { stage: 'question' | 'review' | 'told'; writing: boolean; menu: boolean; accepted: boolean }
const FORM: Form = { stage: 'question', writing: false, menu: false, accepted: false }
const ANSWER = 'I ran a Minecraft server for two years.'
const FORM_STEPS: Step<Form>[] = [
  { who: 'Kit', to: 'box', set: { writing: true }, ms: 2100 },
  { set: { stage: 'review' }, ms: 700 },
  { who: 'Maple', to: 'answer', click: false, ms: 1300 },
  { who: 'Juno', to: 'accept', set: { accepted: true }, ms: 1900 },
  { set: { stage: 'told' }, ms: 2800 },
]

export function FormScene() {
  return (
    <Scene label="An application in Discord: Kit answers questions in direct messages, Juno accepts it, and Kit gets the role" start={FORM} steps={FORM_STEPS} still={{ stage: 'review', accepted: false }} height={290} tall={350}>
      {(s) => s.stage === 'review' ? (
        <>
          <Head># applications</Head>
          <div className="live-embed live-pop" style={{ '--side': s.accepted ? '#3fa45b' : undefined } as React.CSSProperties}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 4 }}><Avatar who="Kit" size={18} /> kit</div>
            <Title>Moderator application</Title>
            <strong>Time zone?</strong><br />Central Europe<br />
            <span data-t="answer" style={{ display: 'block' }}><strong>Why you?</strong><br />{ANSWER}</span>
            <div style={{ marginTop: 6 }}><Head>Status</Head><span key={String(s.accepted)} className="live-pop" style={{ display: 'inline-block', color: s.accepted ? '#7bd694' : undefined }}>{s.accepted ? 'Accepted by Juno' : 'Waiting for an answer'}</span></div>
          </div>
          {!s.accepted && (
            <div className="live-row">
              <Press t="accept" tone="green">Accept</Press>
              <Press tone="red">Reject</Press>
              <Press>Accept with reason</Press>
              <Press>Reject with reason</Press>
            </div>
          )}
        </>
      ) : (
        <>
          <Head>@ Tutla Assistant</Head>
          {s.stage === 'question' ? (
            <Message who="Tutla Assistant">
              <div className="live-embed" style={{ margin: '3px 0 7px', color: 'var(--text-body)' }}>
                <Title>Why you?</Title>
                Answer with a message of up to 1,500 characters.
                <div style={{ marginTop: 6, color: 'var(--text-muted)', fontSize: '0.64rem' }}>Moderator application · question 2 of 2</div>
              </div>
              <Press tone="red">Cancel</Press>
            </Message>
          ) : (
            <Message who="Tutla Assistant">
              <div className="live-embed" style={{ '--side': '#3fa45b', marginTop: 3, color: 'var(--text-body)' } as React.CSSProperties}>
                <Title>You&apos;re in! 🎉</Title>
                Your moderator application was accepted. You now have the role <Mention who="Moderator" />.
              </div>
            </Message>
          )}
          <Box channel="@Tutla Assistant" writing={s.writing && s.stage === 'question' ? ANSWER : null} />
        </>
      )}
    </Scene>
  )
}

// ── embeds ───────────────────────────────────────────────────────────────────

const COLOURS = ['#cdb17f', '#5865f2', '#3fa45b', '#f58fb0']
interface Editor { title: boolean; text: boolean; colour: string; sent: boolean }
const EDITOR: Editor = { title: false, text: false, colour: COLOURS[0], sent: false }
const EDITOR_STEPS: Step<Editor>[] = [
  { who: 'Maple', to: 'title', set: { title: true }, ms: 1300 },
  { who: 'Maple', to: 'text', set: { text: true }, ms: 2100 },
  { who: 'Kit', to: 'preview', click: false, ms: 1200 },
  { who: 'Maple', to: COLOURS[3], set: { colour: COLOURS[3] }, ms: 1200 },
  { who: 'Maple', to: 'send', set: { sent: true }, ms: 2400 },
]

export function EmbedScene() {
  const label = (text: string) => <div style={{ fontSize: '0.64rem', color: 'var(--text-muted)', marginBottom: 3 }}>{text}</div>
  return (
    <Scene label="The embed editor: Maple writes a title and a description with a variable, picks pink, and sends it, while a preview shows the result" start={EDITOR} steps={EDITOR_STEPS} height={290} tall={420}>
      {(s) => (
        <div style={{ display: 'grid', gap: 14, gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 190px), 1fr))', alignItems: 'center' }}>
          <div style={{ display: 'grid', gap: 9 }}>
            <div>{label('Title')}<div data-t="title" className="live-field" style={{ color: '#fff' }}>{s.title && <Typed text="Welcome!" speed={70} />}</div></div>
            <div>{label('Description')}<div data-t="text" className="live-field" style={{ minHeight: 64, color: '#fff' }}>{s.text && <Typed text={'Hey ${user.name}, you are member ${server.memberCount}.'} speed={28} />}</div></div>
            <div>{label('Colour')}<div style={{ display: 'flex', gap: 9 }}>{COLOURS.map((c) => <span key={c} data-t={c} style={{ width: 20, height: 20, borderRadius: 6, background: c }} />)}</div></div>
            <div className="live-row"><Press t="send" tone="green" off={s.sent}>{s.sent ? 'Sent' : 'Send'}</Press><Press>Save</Press></div>
          </div>
          <div>
            {label('Preview')}
            <div data-t="preview" className="live-embed" style={{ '--side': s.colour, minHeight: 96 } as React.CSSProperties}>
              {s.title && <div className="live-pop"><Title>Welcome!</Title></div>}
              {s.text && <div className="live-pop">Hey Alice, you are member 1,024.</div>}
            </div>
          </div>
        </div>
      )}
    </Scene>
  )
}

// ── levels ───────────────────────────────────────────────────────────────────

interface Levels { xp: number; level: number; gain: number; rank: 2 | 3; up: boolean }
const LEVELS: Levels = { xp: 2310, level: 17, gain: 0, rank: 3, up: false }
const LEVEL_STEPS: Step<Levels>[] = [
  { set: { xp: 2334, gain: 24 }, ms: 1000 },
  { set: { xp: 2361, gain: 27 }, ms: 1000 },
  { set: { xp: 2383, gain: 22 }, ms: 1000 },
  { set: { xp: 11, level: 18, gain: 23, up: true }, ms: 900 },
  { who: 'Juno', to: 'role', click: false, ms: 1200 },
  { set: { rank: 2 }, ms: 900 },
  { who: 'Maple', to: 'me', click: false, ms: 2600 },
]

export function LevelScene() {
  return (
    <Scene label="Levels in Discord: Maple earns XP by chatting, reaches level 18, gets a role for it and moves up to second place" start={LEVELS} steps={LEVEL_STEPS} height={290} tall={320}>
      {(s) => {
        const next = s.level === 17 ? 2395 : 2620
        const row = (place: number, who: Person, level: number, t?: string) => (
          <div key={who} data-t={t} className="live-swap" style={{ top: (place - 1) * 29, display: 'flex', alignItems: 'center', gap: 9, height: 25, paddingInline: 8, borderRadius: 6, background: t ? 'rgba(var(--gold-rgb), .1)' : undefined }}>
            <span style={{ width: 20 }}>#{place}</span><Avatar who={who} size={18} /><span style={{ color: 'var(--text-primary)' }}>{who}</span><span style={{ marginLeft: 'auto' }}>level {level}</span>
          </div>
        )
        return (
          <>
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 14, padding: 13, borderRadius: 12, background: '#1a160f' }}>
              <Avatar who="Maple" size={50} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
                  <span>RANK #{s.rank}</span>
                  <span>LEVEL <span key={s.level} className="live-pop" style={{ display: 'inline-block', color: 'var(--tan-400)', fontWeight: 800, fontSize: '1.2rem' }}>{s.level}</span></span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', columnGap: 8 }}>
                  <strong style={{ fontSize: '0.95rem' }}>Maple</strong><span>{s.xp.toLocaleString('en')} / {next.toLocaleString('en')} XP</span>
                </div>
                <div style={{ height: 10, borderRadius: 5, marginTop: 6, background: 'rgba(var(--gold-rgb), .14)', overflow: 'hidden' }}>
                  <div style={{ width: `${Math.max(2, (s.xp / next) * 100)}%`, height: '100%', borderRadius: 5, background: 'var(--tan-400)', transition: 'width .6s var(--ease-spring)' }} />
                </div>
              </div>
              {s.gain > 0 && <span key={s.gain} className="live-pop" style={{ position: 'absolute', left: 66, top: 4, padding: '1px 7px', borderRadius: 99, background: 'var(--tan-400)', color: '#14100a', fontWeight: 800, fontSize: '0.64rem' }}>+{s.gain} XP</span>}
            </div>
            <div style={{ minHeight: 24 }}>
              {s.up && <div className="live-pop">🎉 <Mention who="Maple" /> reached level 18! <span data-t="role" style={{ display: 'inline-block', padding: '0 7px', borderRadius: 5, background: 'rgba(183, 155, 255, .18)', color: '#c9b5ff' }}>● Night Owl</span></div>}
            </div>
            <div style={{ position: 'relative', height: 86 }}>
              {row(1, 'Otto', 23)}{row(s.rank === 3 ? 2 : 3, 'Wren', 18)}{row(s.rank, 'Maple', s.level, 'me')}
            </div>
          </>
        )
      }}
    </Scene>
  )
}

// ── moderation ───────────────────────────────────────────────────────────────

interface Warn { writing: string | null; warned: boolean; muted: boolean }
const WARN: Warn = { writing: null, warned: false, muted: false }
const WARN_STEPS: Step<Warn>[] = [
  { ms: 1200 },
  { who: 'Juno', to: 'reply', ms: 700 },
  { who: 'Juno', to: 'box', set: { writing: '!!warn spam' }, ms: 1300 },
  { set: { writing: null, warned: true }, ms: 1500 },
  { set: { muted: true }, ms: 2600 },
]

export function WarnScene() {
  return (
    <Scene label="Moderation in Discord: Juno replies to a spam message with !!warn spam, the message is kept as evidence, and the third warning mutes the member" start={WARN} steps={WARN_STEPS} still={{ warned: true, muted: true }} height={300} tall={360}>
      {(s) => (
        <>
          <Head># general</Head>
          <Message who="Kit"><span data-t="reply">FREE NITRO click here discord-gift.example</span></Message>
          {s.warned && (
            <Message who="Tutla Assistant">
              <div className="live-embed"><Title>Case 41 · Warning</Title>Kit · Spamming<br /><span style={{ color: 'var(--text-muted)' }}>Evidence: FREE NITRO click here…</span></div>
              <span style={{ color: 'var(--text-muted)' }}>3 active warnings</span>
            </Message>
          )}
          {s.muted && (
            <Message who="Tutla Assistant">
              <div className="live-embed"><Title>Case 42 · Mute</Title>Kit · 3 warnings in 30 days · 1 hour<br /><span style={{ color: 'var(--text-muted)' }}>By a punishment rule</span></div>
            </Message>
          )}
          <Box channel="#general" writing={s.writing} />
        </>
      )}
    </Scene>
  )
}

// ── staff management ─────────────────────────────────────────────────────────

const STAFF = [['Juno', 'Moderator', 412], ['Maple', 'Helper', 268], ['Fern', 'Helper', 241]] as const
interface Staff { points: number; asked: boolean; promoted: boolean }
const STAFF_START: Staff = { points: 268, asked: false, promoted: false }
const STAFF_STEPS: Step<Staff>[] = [
  { set: { points: 284 }, ms: 900 },
  { set: { points: 301 }, ms: 900 },
  { set: { asked: true }, ms: 1400 },
  { who: 'Juno', to: 'approve', set: { promoted: true }, ms: 1300 },
  { ms: 2400 },
]

export function StaffScene() {
  return (
    <Scene label="Staff management: Maple earns points for helping, reaches the goal of the next rank, and Juno approves the promotion" start={STAFF_START} steps={STAFF_STEPS} still={{ points: 301, asked: true, promoted: true }} height={300} tall={360}>
      {(s) => (
        <>
          <Head># staff-board</Head>
          <div className="live-embed">
            <Title>Staff leaderboard · last 30 days</Title>
            {STAFF.map(([who, rank, points], i) => (
              <div key={who} className="live-row" style={{ justifyContent: 'space-between' }}>
                <span>{i + 1}. {who} · <span style={{ color: 'var(--text-muted)' }}>{who === 'Maple' && s.promoted ? 'Moderator' : rank}</span></span>
                <strong>{who === 'Maple' ? s.points : points}</strong>
              </div>
            ))}
            <div style={{ marginTop: 6, height: 6, borderRadius: 3, background: '#3a3a3a' }}>
              <div style={{ width: `${Math.min(100, (s.points / 300) * 100)}%`, height: 6, borderRadius: 3, background: 'var(--tan-400)', transition: 'width .6s' }} />
            </div>
            <span style={{ color: 'var(--text-muted)', fontSize: '0.68rem' }}>Maple: {s.points} of 300 points for Moderator</span>
          </div>
          {s.asked && (
            <Message who="Tutla Assistant">
              <div className="live-embed"><Title>Promotion suggested</Title><Mention who="Maple" /> reached 300 points: Helper → Moderator</div>
              {!s.promoted ? (
                <div className="live-row" style={{ marginTop: 7 }}><Press t="approve" tone="green">Approve</Press><Press tone="red">Deny</Press></div>
              ) : (
                <div style={{ marginTop: 7 }}>🎉 <Mention who="Maple" /> is now a Moderator. Approved by Juno.</div>
              )}
            </Message>
          )}
        </>
      )}
    </Scene>
  )
}
