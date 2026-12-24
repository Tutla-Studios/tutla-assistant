import {
    ChannelType,
    EmbedBuilder, MessageFlags, type AutocompleteInteraction,
    type ButtonInteraction,
    type ChatInputCommandInteraction
} from 'discord.js'
import { SlashCommandSubcommandGroupBuilder } from 'discord.js'
import { defineCommand, serverSlash, subcommand, required, named, type CommandMeta } from '@/bot/command'
import { CommandError } from '@/bot/helpers/errors'
import { NO_PINGS } from '@/bot/helpers/replies'
import { MusicPlayer, clock, getPlayer, trackLink, type LoopMode } from './player'
import { resolve, search, spotifySearchConfigured, type Source } from './sources'
import { assertInServer } from '@/systems/shared/command'
import { SettingError } from '@/systems/settings/builder'
import { addBlock, allowedTracks, cleanQueue, mayControl, musicRules, removeBlock } from './rules'

const source = (ctx: ChatInputCommandInteraction | AutocompleteInteraction) => (ctx.options.getString('source') ?? 'youtube') as Source

/** The player, if the user is listening to it and may use this control. Others shouldn't be able to stop the music. */
async function controlled(ctx: ChatInputCommandInteraction<'cached'> | ButtonInteraction<'cached'>, what: string): Promise<MusicPlayer> {
  const player = getPlayer(ctx.guildId)
  if (!player) throw new CommandError('Nothing is playing.')
  if (ctx.member.voice.channelId !== player.listeningIn.id) {
    throw new CommandError(`Join ${player.listeningIn} to control the music.`)
  }
  await mayControl(ctx.member, player, what)
  return player
}

const BLACKLIST: CommandMeta = { premium: false, permissions: ['ManageGuild'], staffPermission: 'musicBlacklist' }

async function blacklist(ctx: ChatInputCommandInteraction<'cached'>, sub: string) {
  if (sub === 'list') {
    const { blocks } = await musicRules(ctx.guildId)
    const lines = blocks.slice(0, 30).map((b) => `\`#${b.id}\` ${b.kind === 'user' ? `<@${b.value}>` : b.kind === 'word' ? `the word "${b.value}"` : b.label}${b.reason ? ` · ${b.reason}` : ''}`)
    return ctx.reply({ embeds: [new EmbedBuilder().setColor(0xcdb17f).setTitle('Music blacklist').setDescription(lines.join('\n') || 'Nothing is blocked.')], allowedMentions: NO_PINGS, flags: MessageFlags.Ephemeral })
  }
  try {
    if (sub === 'remove') {
      await removeBlock(ctx.guild, ctx.options.getInteger('id', true))
      return ctx.reply({ content: 'Removed from the blacklist.', flags: MessageFlags.Ephemeral })
    }
    const kind = sub === 'user' ? 'user' : sub === 'word' ? 'word' : 'song'
    const value = kind === 'user' ? ctx.options.getUser('member', true).id : ctx.options.getString(kind === 'word' ? 'word' : 'song', true)
    let label = kind === 'user' ? ctx.options.getUser('member', true).username : value
    if (kind === 'song') {
      const [track] = await resolve(value, 'youtube').catch(() => [])
      if (track) label = `${track.title} · ${track.artist}`.slice(0, 200)
      await addBlock(ctx.guild, kind, track?.url ?? value, ctx.options.getString('reason'), ctx.user.id, label)
    } else await addBlock(ctx.guild, kind, value, ctx.options.getString('reason'), ctx.user.id, label)
  } catch (err) {
    if (err instanceof SettingError) throw new CommandError(err.message)
    throw err
  }
  const removed = await cleanQueue(ctx.guildId, getPlayer(ctx.guildId))
  return ctx.reply({ content: `Blocked.${removed ? ` ${removed} song${removed === 1 ? ' was' : 's were'} taken out of the queue.` : ''}`, flags: MessageFlags.Ephemeral })
}

async function play(ctx: ChatInputCommandInteraction<'cached'>) {
  const channel =
    ctx.options.getChannel('channel', false, [ChannelType.GuildVoice, ChannelType.GuildStageVoice]) ?? ctx.member.voice.channel
  if (!channel) throw new CommandError('Join a voice channel first, or pick one with the `channel` option.')

  await ctx.deferReply()
  const found = await resolve(ctx.options.getString('song', true), source(ctx))
  if (!found.length) throw new CommandError('That playlist is empty.')
  const { tracks, removed } = await allowedTracks(ctx.member, getPlayer(ctx.guildId) ?? null, found)
  const player = await MusicPlayer.join(channel, ctx.channel)
  const starting = !player.current
  const added = player.add(tracks.map((t) => ({ ...t, requestedBy: ctx.user.id })))

  const what = tracks.length === 1 ? `**${trackLink(tracks[0])}** (${clock(tracks[0].duration)})` : `**${added} songs**`
  await ctx.editReply({
    content: `${starting ? `Playing ${what} in ${player.listeningIn}` : `Added ${what} to the queue`}${removed ? ` (${removed} left out: blocked here or too long)` : ''}`,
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

const NEXT_LOOP: Record<LoopMode, LoopMode> = { off: 'track', track: 'queue', queue: 'off' }

export default defineCommand({
  category: 'Music',
  scope: 'Global',
  help: 'Plays music in your voice channel, with a queue, loop and shuffle.',
  premium: true,
  subcommands: {
    play: { help: 'Plays a song in your voice channel, or adds it to the queue. Search YouTube or Spotify by name, or paste a link to a song, album or playlist.', example: '/player play' },
    pause: { help: 'Pauses the music, or resumes it.' },
    skip: { help: 'Skips to the next song in the queue.' },
    stop: { help: 'Stops the music, clears the queue and leaves the voice channel.' },
    queue: { help: 'Shows what is playing and what comes next.' },
    nowplaying: { help: 'Shows the current song and how far in it is.' },
    loop: { help: 'Repeats the current song or the whole queue.' },
    shuffle: { help: 'Puts the queue in a random order.' },
    remove: { help: 'Removes a song from the queue by its position in /player queue.' },
    'blacklist song': { ...BLACKLIST, help: 'Blocks a song in this server, by its link or name.' },
    'blacklist word': { ...BLACKLIST, help: 'Blocks songs with a word in their title.' },
    'blacklist user': { ...BLACKLIST, help: 'Stops a member from playing music in this server.' },
    'blacklist remove': { ...BLACKLIST, help: 'Takes something off the music blacklist.' },
    'blacklist list': { ...BLACKLIST, help: 'Shows the music blacklist.' },
  },
  data: serverSlash('player', 'Play music in a voice channel')
    .addSubcommand(
      subcommand('play', 'Play a song from YouTube or Spotify')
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
    .addSubcommand(subcommand('pause', 'Pause or resume the music'))
    .addSubcommand(subcommand('skip', 'Skip the current song'))
    .addSubcommand(subcommand('stop', 'Stop the music and leave'))
    .addSubcommand(subcommand('queue', 'Show the queue'))
    .addSubcommand(subcommand('nowplaying', 'Show the current song'))
    .addSubcommand(
      subcommand('loop', 'Repeat the song or the queue')
        .addStringOption((o) =>
          o
            .setName('mode')
            .setDescription('What to repeat')
            .setRequired(true)
            .addChoices({ name: 'Off', value: 'off' }, { name: 'Song', value: 'track' }, { name: 'Queue', value: 'queue' }),
        ),
    )
    .addSubcommand(subcommand('shuffle', 'Shuffle the queue'))
    .addSubcommand(
      subcommand('remove', 'Remove a song from the queue')
        .addIntegerOption(required('position', 'Position in /player queue', { min: 1 })),
    )
    .addSubcommandGroup(
      new SlashCommandSubcommandGroupBuilder().setName('blacklist').setDescription('What may not be played here')
        .addSubcommand(subcommand('song', 'Block a song').addStringOption(required('song', 'A link, or the name of the song')).addStringOption(named('reason', 'Why')))
        .addSubcommand(subcommand('word', 'Block songs with a word in their title').addStringOption(required('word', 'The word')).addStringOption(named('reason', 'Why')))
        .addSubcommand(subcommand('user', 'Stop a member from playing music').addUserOption(required('member', 'Who')).addStringOption(named('reason', 'Why')))
        .addSubcommand(subcommand('remove', 'Take something off the blacklist').addIntegerOption(required('id', 'Its number in /player blacklist list', { min: 1 })))
        .addSubcommand(subcommand('list', 'Show the blacklist')),
    ),

  async execute(ctx) {
    assertInServer(ctx)
    const sub = ctx.options.getSubcommand()
    if (ctx.options.getSubcommandGroup(false) === 'blacklist') return void (await blacklist(ctx, sub))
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
      await ctx.reply({ embeds, allowedMentions: NO_PINGS })
      return
    }

    const player = await controlled(ctx, sub)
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
  },

  async autocomplete(ctx) {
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
  },

  /** The buttons under the "now playing" message. */
  async button(i) {
    if (!i.inCachedGuild()) return
    const action = i.customId.split(':')[1]
    const player = await controlled(i, action)
    await i.deferUpdate()
    switch (action) {
      case 'toggle': player.togglePause(); return
      case 'skip': player.skip(); return
      case 'loop': player.setLoop(NEXT_LOOP[player.loop]); return
      case 'stop': player.close(); return
    }
  },
})
