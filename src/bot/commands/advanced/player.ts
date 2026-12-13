import {
  ChannelType,
  EmbedBuilder,
  InteractionContextType,
  MessageFlags,
  SlashCommandBuilder,
  type AutocompleteInteraction,
  type ButtonInteraction,
  type ChatInputCommandInteraction,
} from 'discord.js'
import { CommandCategory, CommandScope, type CommandMeta } from '@/bot/commands/types'
import { CommandError } from '@/bot/utils/http'
import { MusicPlayer, clock, getPlayer, trackLink, type LoopMode } from '@/bot/music/player'
import { resolve, search, spotifySearchConfigured, type Source } from '@/bot/music/sources'

export const scope = CommandScope.Global
export const category = CommandCategory.Music
export const premium = true
export const help = 'Plays music in your voice channel, with a queue, loop and shuffle.'
export const subcommands: Record<string, CommandMeta> = {
  play: { help: 'Plays a song in your voice channel, or adds it to the queue. Search YouTube or Spotify by name, or paste a link to a song, album or playlist.', example: '/player play' },
  pause: { help: 'Pauses the music, or resumes it.' },
  skip: { help: 'Skips to the next song in the queue.' },
  stop: { help: 'Stops the music, clears the queue and leaves the voice channel.' },
  queue: { help: 'Shows what is playing and what comes next.' },
  nowplaying: { help: 'Shows the current song and how far in it is.' },
  loop: { help: 'Repeats the current song or the whole queue.' },
  shuffle: { help: 'Puts the queue in a random order.' },
  remove: { help: 'Removes a song from the queue by its position in /player queue.' },
}

export const data = new SlashCommandBuilder()
  .setName('player')
  .setDescription('Play music in a voice channel')
  .setContexts(InteractionContextType.Guild)
  .addSubcommand((s) =>
    s
      .setName('play')
      .setDescription('Play a song from YouTube or Spotify')
      .addStringOption((o) =>
        o.setName('song').setDescription('Name of a song, or a YouTube or Spotify link').setRequired(true).setMaxLength(300).setAutocomplete(true),
      )
      .addStringOption((o) =>
        o
          .setName('source')
          .setDescription('Where to search (default: YouTube)')
          .addChoices({ name: 'YouTube', value: 'youtube' }, { name: 'Spotify', value: 'spotify' }),
      )
      .addChannelOption((o) =>
        o
          .setName('channel')
          .setDescription('Voice channel (default: the one you are in)')
          .addChannelTypes(ChannelType.GuildVoice, ChannelType.GuildStageVoice),
      ),
  )
  .addSubcommand((s) => s.setName('pause').setDescription('Pause or resume the music'))
  .addSubcommand((s) => s.setName('skip').setDescription('Skip the current song'))
  .addSubcommand((s) => s.setName('stop').setDescription('Stop the music and leave'))
  .addSubcommand((s) => s.setName('queue').setDescription('Show the queue'))
  .addSubcommand((s) => s.setName('nowplaying').setDescription('Show the current song'))
  .addSubcommand((s) =>
    s
      .setName('loop')
      .setDescription('Repeat the song or the queue')
      .addStringOption((o) =>
        o
          .setName('mode')
          .setDescription('What to repeat')
          .setRequired(true)
          .addChoices({ name: 'Off', value: 'off' }, { name: 'Song', value: 'track' }, { name: 'Queue', value: 'queue' }),
      ),
  )
  .addSubcommand((s) => s.setName('shuffle').setDescription('Shuffle the queue'))
  .addSubcommand((s) =>
    s
      .setName('remove')
      .setDescription('Remove a song from the queue')
      .addIntegerOption((o) => o.setName('position').setDescription('Position in /player queue').setRequired(true).setMinValue(1)),
  )

const source = (ctx: ChatInputCommandInteraction | AutocompleteInteraction) => (ctx.options.getString('source') ?? 'youtube') as Source

export async function autocomplete(ctx: AutocompleteInteraction) {
  const typed = ctx.options.getFocused().trim()
  const from = source(ctx)
  if (typed.length < 3 || /^https?:/i.test(typed) || (from === 'spotify' && !spotifySearchConfigured())) {
    await ctx.respond([])
    return
  }
  // Discord gives up after 3 seconds.
  const results = await Promise.race([
    search(typed, from).catch(() => []),
    new Promise<[]>((done) => setTimeout(done, 2500, [])),
  ])
  await ctx.respond(
    results.slice(0, 10).map((t) => ({
      name: `${t.title.slice(0, 60)} · ${t.artist.slice(0, 25)} (${clock(t.duration)})`,
      value: t.url,
    })),
  )
}

/** The player, if the user is listening to it. Others shouldn't be able to stop the music. */
function controlled(ctx: ChatInputCommandInteraction<'cached'> | ButtonInteraction<'cached'>): MusicPlayer {
  const player = getPlayer(ctx.guildId)
  if (!player) throw new CommandError('Nothing is playing.')
  if (ctx.member.voice.channelId !== player.listeningIn.id) {
    throw new CommandError(`Join ${player.listeningIn} to control the music.`)
  }
  return player
}

async function play(ctx: ChatInputCommandInteraction<'cached'>) {
  const channel =
    ctx.options.getChannel('channel', false, [ChannelType.GuildVoice, ChannelType.GuildStageVoice]) ?? ctx.member.voice.channel
  if (!channel) throw new CommandError('Join a voice channel first, or pick one with the `channel` option.')

  await ctx.deferReply()
  const tracks = await resolve(ctx.options.getString('song', true), source(ctx))
  if (!tracks.length) throw new CommandError('That playlist is empty.')
  const player = await MusicPlayer.join(channel, ctx.channel)
  const starting = !player.current
  const added = player.add(tracks.map((t) => ({ ...t, requestedBy: ctx.user.id })))

  const what = tracks.length === 1 ? `**${trackLink(tracks[0])}** (${clock(tracks[0].duration)})` : `**${added} songs**`
  await ctx.editReply({
    content: starting ? `Playing ${what} in ${player.listeningIn}` : `Added ${what} to the queue`,
    flags: MessageFlags.SuppressEmbeds,
  })
}

function queueEmbed(player: MusicPlayer) {
  const shown = player.queue.slice(0, 15)
  const lines = shown.map((t, i) => `\`${i + 1}.\` ${trackLink({ ...t, title: t.title.slice(0, 50) })} (${clock(t.duration)})`)
  if (player.queue.length > shown.length) lines.push(`…and ${player.queue.length - shown.length} more`)
  return new EmbedBuilder()
    .setColor(0xcdb17f)
    .setTitle('Queue')
    .setDescription(
      `**Now playing:** ${player.current ? trackLink(player.current) : 'nothing'}\n\n${lines.join('\n') || 'Nothing else is queued.'}`,
    )
    .setFooter({ text: `Loop: ${player.loop}` })
}

export async function execute(ctx: ChatInputCommandInteraction) {
  if (!ctx.inCachedGuild()) throw new CommandError('This command only works in servers I have been added to.')
  const sub = ctx.options.getSubcommand()
  if (sub === 'play') return play(ctx)

  if (sub === 'queue' || sub === 'nowplaying') {
    const player = getPlayer(ctx.guildId)
    if (!player?.current) throw new CommandError('Nothing is playing.')
    if (sub === 'queue') {
      await ctx.reply({ embeds: [queueEmbed(player)] })
      return
    }
    const { embeds } = player.view()
    embeds[0].setFooter({ text: `${clock(player.position)} / ${clock(player.current.duration)}` })
    await ctx.reply({ embeds, allowedMentions: { parse: [] } })
    return
  }

  const player = controlled(ctx)
  switch (sub) {
    case 'pause':
      await ctx.reply(player.togglePause() ? 'Paused.' : 'Resumed.')
      return
    case 'skip': {
      const skipped = player.current
      player.skip()
      await ctx.reply({ content: skipped ? `Skipped ${trackLink(skipped)}` : 'Skipped.', flags: MessageFlags.SuppressEmbeds })
      return
    }
    case 'stop':
      player.close()
      await ctx.reply('Stopped.')
      return
    case 'loop': {
      const mode = ctx.options.getString('mode', true) as LoopMode
      player.setLoop(mode)
      await ctx.reply(mode === 'off' ? 'Loop is off.' : `Looping the ${mode === 'track' ? 'song' : 'queue'}.`)
      return
    }
    case 'shuffle':
      player.shuffle()
      await ctx.reply('Shuffled the queue.')
      return
    case 'remove': {
      const [removed] = player.queue.splice(ctx.options.getInteger('position', true) - 1, 1)
      if (!removed) throw new CommandError("There's no song at that position.")
      await ctx.reply({ content: `Removed ${trackLink(removed)}`, flags: MessageFlags.SuppressEmbeds })
      return
    }
  }
}

const NEXT_LOOP: Record<LoopMode, LoopMode> = { off: 'track', track: 'queue', queue: 'off' }

/** The buttons under the "now playing" message. */
export async function button(i: ButtonInteraction) {
  if (!i.inCachedGuild()) return
  const player = controlled(i)
  await i.deferUpdate()
  switch (i.customId.split(':')[1]) {
    case 'toggle': player.togglePause(); return
    case 'skip': player.skip(); return
    case 'loop': player.setLoop(NEXT_LOOP[player.loop]); return
    case 'stop': player.close(); return
  }
}
