/** One music player per server: its voice connection, queue and "now playing" message. */
import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  EmbedBuilder,
  PermissionFlagsBits,
  type GuildTextBasedChannel,
  type Message,
  type VoiceBasedChannel,
} from 'discord.js'
import {
  AudioPlayerStatus,
  NoSubscriberBehavior,
  VoiceConnectionStatus,
  createAudioPlayer,
  entersState,
  joinVoiceChannel,
  type VoiceConnection,
} from '@discordjs/voice'
import { CommandError } from '@/bot/helpers/errors'
import { openStream, type AudioStream } from './stream'
import { videoFor, type Track } from './sources'

export type LoopMode = 'off' | 'track' | 'queue'
export type QueuedTrack = Track & { requestedBy: string }

export const MAX_QUEUE = 500
/** Leave after this long with nothing to play, or nobody listening. */
const IDLE_MS = 3 * 60_000

const players = new Map<string, MusicPlayer>()

export const getPlayer = (guildId: string) => players.get(guildId)

/** 225 → "3:45" */
export function clock(total: number | null): string {
  if (total === null) return 'live'
  const s = Math.floor(total)
  const parts = [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60]
  return (parts[0] ? parts : parts.slice(1)).map((n, i) => (i ? String(n).padStart(2, '0') : n)).join(':')
}

const escape = (text: string) => text.replace(/[[\]\\*_~`|]/g, '\\$&')
export const trackLink = (t: Track) => `[${escape(t.title.slice(0, 80))}](${t.url})`

export class MusicPlayer {
  readonly queue: QueuedTrack[] = []
  current: QueuedTrack | null = null
  loop: LoopMode = 'off'

  private readonly audio = createAudioPlayer({ behaviors: { noSubscriber: NoSubscriberBehavior.Pause } })
  private stream: AudioStream | null = null
  private message: Message | null = null
  private skipping = false
  private busy = false
  private closed = false
  private idleSince = Date.now()
  private readonly watchdog: NodeJS.Timeout

  private constructor(
    private readonly connection: VoiceConnection,
    readonly voiceChannel: VoiceBasedChannel,
    private textChannel: GuildTextBasedChannel | null,
  ) {
    connection.subscribe(this.audio)
    this.audio.on('error', (err) => console.error('Voice player error:', err.message))
    this.audio.on(AudioPlayerStatus.Idle, () => void this.advance())
    connection.on(VoiceConnectionStatus.Disconnected, async () => {
      // Either moved to another channel, which reconnects by itself, or kicked.
      try {
        await Promise.race([
          entersState(connection, VoiceConnectionStatus.Signalling, 5000),
          entersState(connection, VoiceConnectionStatus.Connecting, 5000),
        ])
      } catch {
        this.close()
      }
    })
    connection.on(VoiceConnectionStatus.Destroyed, () => this.close())
    this.watchdog = setInterval(() => this.leaveIfIdle(), 30_000)
  }

  /** Get the server's player, joining `voiceChannel` if there isn't one. */
  static async join(voiceChannel: VoiceBasedChannel, textChannel: GuildTextBasedChannel | null): Promise<MusicPlayer> {
    const existing = players.get(voiceChannel.guild.id)
    if (existing) {
      if (existing.listeningIn.id !== voiceChannel.id) {
        throw new CommandError(`I'm already playing in ${existing.listeningIn}. Join it, or use \`/player stop\` there first.`)
      }
      existing.textChannel = textChannel
      return existing
    }

    const me = voiceChannel.guild.members.me
    const permissions = me && voiceChannel.permissionsFor(me)
    if (!permissions?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.Connect, PermissionFlagsBits.Speak])) {
      throw new CommandError(`I need the View Channel, Connect and Speak permissions in ${voiceChannel}.`)
    }
    const connection = joinVoiceChannel({
      channelId: voiceChannel.id,
      guildId: voiceChannel.guild.id,
      adapterCreator: voiceChannel.guild.voiceAdapterCreator,
    })
    try {
      await entersState(connection, VoiceConnectionStatus.Ready, 20_000)
    } catch {
      connection.destroy()
      throw new CommandError("Couldn't connect to that voice channel.")
    }
    // Someone else's /player play got here first while this one was connecting.
    const raced = players.get(voiceChannel.guild.id)
    if (raced) return raced
    if (voiceChannel.type === ChannelType.GuildStageVoice) await me!.voice.setSuppressed(false).catch(() => null)

    const player = new MusicPlayer(connection, voiceChannel, textChannel)
    players.set(voiceChannel.guild.id, player)
    return player
  }

  /** The channel the bot is in now; someone may have dragged it elsewhere. */
  get listeningIn(): VoiceBasedChannel {
    return this.voiceChannel.guild.members.me?.voice.channel ?? this.voiceChannel
  }

  get paused(): boolean {
    return this.audio.state.status === AudioPlayerStatus.Paused
  }

  /** Seconds into the current song. */
  get position(): number {
    return (this.stream?.resource.playbackDuration ?? 0) / 1000
  }

  /** Add songs and start playing if nothing is. Returns how many fitted in the queue. */
  add(tracks: QueuedTrack[]): number {
    const fits = tracks.slice(0, MAX_QUEUE - this.queue.length)
    if (!fits.length) throw new CommandError('The queue is full.')
    this.queue.push(...fits)
    if (!this.current && !this.busy) void this.advance()
    return fits.length
  }

  skip() {
    this.skipping = true
    this.audio.stop(true)
  }

  togglePause(): boolean {
    if (this.paused) this.audio.unpause()
    else this.audio.pause()
    void this.updateMessage()
    return this.paused
  }

  setLoop(mode: LoopMode) {
    this.loop = mode
    void this.updateMessage()
  }

  shuffle() {
    for (let i = this.queue.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[this.queue[i], this.queue[j]] = [this.queue[j], this.queue[i]]
    }
  }

  /** Stop everything and leave the voice channel. */
  close() {
    if (this.closed) return
    this.closed = true
    clearInterval(this.watchdog)
    players.delete(this.voiceChannel.guild.id)
    this.queue.length = 0
    this.current = null
    this.audio.stop(true)
    this.stream?.close()
    if (this.connection.state.status !== VoiceConnectionStatus.Destroyed) this.connection.destroy()
    void this.clearMessage()
  }

  /** Move on to the next song that plays. */
  private async advance() {
    if (this.closed || this.busy) return
    this.busy = true
    try {
      // A song that broke off at the start must not loop, or it would do so forever.
      const played = this.position > 1
      this.stream?.close()
      this.stream = null
      const finished = this.current
      if (finished && played) {
        if (this.loop === 'track' && !this.skipping) this.queue.unshift(finished)
        else if (this.loop === 'queue') this.queue.push(finished)
      }
      this.skipping = false
      this.current = null

      while (!this.closed) {
        const next = this.queue.shift()
        if (!next) break
        this.current = next
        try {
          const stream = await openStream(await videoFor(next))
          if (this.closed) return stream.close()
          if (this.skipping) {
            // Skipped while it was still loading.
            stream.close()
            this.skipping = false
            this.current = null
            continue
          }
          this.stream = stream
          this.audio.play(stream.resource)
          await this.announce()
          return
        } catch (err) {
          // A song that can't play is dropped, even when looping, so this always ends.
          this.current = null
          if (!(err instanceof CommandError)) console.error('Could not play a song:', err)
          const reason = err instanceof CommandError ? err.message : 'Something went wrong.'
          await this.send({ content: `Skipped ${trackLink(next)}: ${reason}` })
        }
      }
      this.idleSince = Date.now()
      await this.clearMessage()
    } finally {
      this.busy = false
      // The song can end (or be skipped) while the code above was still announcing it.
      if (this.current && this.audio.state.status === AudioPlayerStatus.Idle && !this.closed) void this.advance()
      else if (!this.current && this.queue.length && !this.closed) void this.advance()
    }
  }

  private leaveIfIdle() {
    const channelId = this.listeningIn.id
    const listeners = this.voiceChannel.guild.voiceStates.cache.filter((v) => v.channelId === channelId && !v.member?.user.bot)
    if (this.current && listeners.size) this.idleSince = Date.now()
    else if (Date.now() - this.idleSince > IDLE_MS) this.close()
  }

  // ── now playing message ────────────────────────────────────────────────────

  view() {
    const t = this.current
    const embed = new EmbedBuilder().setColor(0xcdb17f)
    if (!t) return { embeds: [embed.setDescription('Nothing is playing.')], components: [] }
    embed
      .setAuthor({ name: this.paused ? 'Paused' : 'Now playing' })
      .setDescription(`**${trackLink(t)}**\n${escape(t.artist)}`)
      .addFields(
        { name: 'Length', value: clock(t.duration), inline: true },
        { name: 'Requested by', value: `<@${t.requestedBy}>`, inline: true },
        { name: 'Up next', value: this.queue[0] ? trackLink(this.queue[0]) : 'Nothing', inline: true },
      )
    if (t.thumbnail) embed.setThumbnail(t.thumbnail)
    const button = (id: string, label: string, style = ButtonStyle.Secondary) =>
      new ButtonBuilder().setCustomId(`player:${id}`).setLabel(label).setStyle(style)
    return {
      embeds: [embed],
      components: [
        new ActionRowBuilder<ButtonBuilder>().addComponents(
          button('toggle', this.paused ? 'Resume' : 'Pause'),
          button('skip', 'Skip'),
          button('loop', `Loop: ${this.loop}`),
          button('stop', 'Stop', ButtonStyle.Danger),
        ),
      ],
    }
  }

  private async send(content: Parameters<GuildTextBasedChannel['send']>[0]) {
    // The bot may not be allowed to write here; the music goes on regardless.
    return (await this.textChannel?.send(content).catch(() => null)) ?? null
  }

  private async announce() {
    await this.clearMessage()
    this.message = await this.send({ ...this.view(), allowedMentions: { parse: [] } })
    if (this.closed) await this.clearMessage()
  }

  private async updateMessage() {
    await this.message?.edit({ ...this.view(), allowedMentions: { parse: [] } }).catch(() => null)
  }

  private async clearMessage() {
    const message = this.message
    this.message = null
    await message?.delete().catch(() => null)
  }
}
