// Server only: imports the bot, so that limits and Premium tools on these pages are the ones it really has.
// Must come first, like in the catalog: the commands have to start the import cycle.
import '@/bot/commands'
import { MAX_QUEUE } from '@/systems/music/player'
import { MAX_RULES } from '@/systems/autodelete/autodelete'
import { MAX_FORMS } from '@/systems/forms/forms'
import { MAX_RUNNING, MAX_WINNERS } from '@/systems/giveaways/giveaways'
import { MAX_ROLE_MESSAGES } from '@/systems/roles/roles'
import { MAX_EMBEDS } from '@/systems/embeds/embeds'
import { MAX_PANELS } from '@/systems/tickets/tickets'
import { OPS } from '@/systems/studio/ops'
import { FORM_LIMITS } from '@/systems/forms/types'
import { MAX_LEVEL } from '@/systems/levels/types'
import { LIMITS } from '@/lib/messages/message-spec'
import type { FeatureSlug } from './list'

export interface FeatureContent {
  /** For search results: about 150 characters. */
  description: string
  intro: string
  points: { title: string; text: string }[]
  /** How to set it up, in order. */
  steps: string[]
  /** What is free, how much of it, and what needs Premium. */
  cost: string
  faq: { question: string; answer: string }[]
  /** Commands that belong to it, without their subcommands. */
  commands: string[]
  related: FeatureSlug[]
}

const ADD = 'Add Tutla Assistant to your server.'
const dashboard = (page: string) => `Open the dashboard on this site, sign in, choose your server and go to ${page}.`

const premiumTools = OPS.filter((o) => o.premium).map((o) => o.label)

export const CONTENT: Record<FeatureSlug, FeatureContent> = {
  tickets: {
    description: `Free Discord ticket bot with private threads or channels, claiming, transcripts and a web dashboard. Up to ${MAX_PANELS} ticket panels per server.`,
    intro: 'Members press a button and get a private place to talk to your staff. You design the panel on the web and answer in Discord.',
    points: [
      { title: 'Threads or channels', text: 'Open tickets as private threads, or as channels in a category of your choice.' },
      { title: 'Kinds of ticket', text: 'Give one panel up to 25 options, such as support, reports and partnerships, as buttons or as a menu.' },
      { title: 'Claim, close, reopen', text: 'Staff claim a ticket so that everyone knows who has it, and can reopen one that was closed too early.' },
      { title: 'Transcripts', text: 'Closing a ticket can post the conversation as a text file in a channel you choose. Staff can also download it at any time.' },
      { title: 'Ask first', text: 'Have members write what it is about before the ticket opens.' },
      { title: 'Your own messages', text: 'Design the panel and the first message of a ticket in the embed editor, with variables like the name of the member.' },
    ],
    steps: [
      ADD,
      dashboard('Ticket panels'),
      'Press "New ticket panel", choose a channel for it and add the kinds of ticket.',
      'Choose private threads or channels, and the roles that can see tickets.',
      'Save. The panel appears in your channel, ready to use.',
    ],
    cost: `Free. A server can have ${MAX_PANELS} ticket panels, and you decide whether a member can have 1 to 10 tickets open at once.`,
    faq: [
      { question: 'Who can see a ticket?', answer: 'The member who opened it and the staff roles you chose. People who can manage channels or administer the server can also get in, as Discord allows them to.' },
      { question: 'Can members close their own ticket?', answer: 'Yes. Claiming, reopening, deleting and downloading the transcript are for staff.' },
      { question: 'How long can a transcript be?', answer: 'It has the last 2,000 messages of the ticket.' },
    ],
    commands: [],
    related: ['applications', 'embeds', 'moderation'],
  },
  applications: {
    description: `Free Discord application bot for staff applications and forms. Ask up to ${FORM_LIMITS.questions} questions, accept or reject in Discord, and give roles automatically.`,
    intro: 'Collect staff applications, sign-ups and feedback with a button. Review the answers in Discord or on the web, and the bot tells the member.',
    points: [
      { title: 'In a window or in DMs', text: 'Members fill in a pop-up window, or answer question by question in a direct message.' },
      { title: 'Accept and reject', text: 'Reviewers decide with a button and can add a reason. The member gets a direct message with your own text.' },
      { title: 'Roles for accepted members', text: 'Accepting an application can give the member their new roles right away.' },
      { title: 'Short, long or multiple choice', text: `Up to ${FORM_LIMITS.questions} questions in a form, and up to ${FORM_LIMITS.choices} choices for a question.` },
      { title: 'Who can apply', text: 'Ask for a role first, and set how many days somebody waits before they can apply again.' },
      { title: 'All answers in one place', text: 'Filter submissions by form and status in the dashboard.' },
    ],
    steps: [
      ADD,
      dashboard('All forms'),
      'Press "New form", add your questions, and choose the channel answers go to.',
      'Turn on "This is an application" to accept and reject answers, and choose the roles accepted members get.',
      'Choose the channel for the button and save.',
    ],
    cost: `Free. A server can have ${MAX_FORMS} forms with ${FORM_LIMITS.questions} questions each.`,
    faq: [
      { question: 'Who can review applications?', answer: 'The reviewer roles you choose, people who manage the server, and your team on the dashboard.' },
      { question: 'Can I use it for surveys?', answer: 'Yes. Without "This is an application", a form only collects answers.' },
      { question: 'How long are answers kept?', answer: 'Handled submissions are removed from the dashboard 30 days later.' },
    ],
    commands: [],
    related: ['tickets', 'reaction-roles', 'embeds'],
  },
  levels: {
    description: 'Free Discord leveling bot with XP for messages and voice, rank cards, a leaderboard, role rewards and XP boosts. Set it up on a web dashboard.',
    intro: 'Reward the people who keep your server alive. Members earn XP by chatting and talking in voice, and get roles as they level up.',
    points: [
      { title: 'XP for chat and voice', text: 'Choose how much XP a message and a minute in voice are worth, and how long until the next message counts.' },
      { title: 'Roles as rewards', text: 'Give roles at the levels you choose. Keep the earlier ones, or only the highest.' },
      { title: 'Rank cards', text: '/level shows a card with the level, rank and progress of a member.' },
      { title: 'Leaderboard', text: 'See who is most active with /leaderboard, or in the dashboard.' },
      { title: 'Boosts', text: 'Give extra XP to some roles, for example your server boosters.' },
      { title: 'Announcements', text: 'Congratulate members where they are, in one channel or in a DM, with a message you wrote.' },
    ],
    steps: [
      ADD,
      dashboard('Levels'),
      'Set the XP for messages and voice, then add roles for levels.',
      'Choose where new levels are announced, turn levels on and save.',
    ],
    cost: `Free, including voice XP and role rewards. You can add up to 50 level roles and 25 boosts, and levels go up to ${MAX_LEVEL}.`,
    faq: [
      { question: 'Can members farm XP alone in a voice channel?', answer: 'No. Voice XP needs at least two people in the channel, and it skips the AFK channel and members who are deafened.' },
      { question: 'Can I leave out channels or roles?', answer: 'Yes. Choose the channels and roles that earn no XP.' },
      { question: 'What happens when somebody leaves and comes back?', answer: 'They keep their XP and get their level roles again.' },
      { question: "Can I change someone's XP?", answer: 'Yes, with /xp or in the dashboard. You can add, remove, set or reset it.' },
    ],
    commands: ['level', 'leaderboard', 'xp'],
    related: ['reaction-roles', 'giveaways', 'moderation'],
  },
  moderation: {
    description: 'Free Discord moderation bot: automatic word filters, spam account bans, logs, and commands to ban, kick, time out and purge. Set up on the web.',
    intro: 'Filter messages, stop spam accounts as they join, and see what happened in your server afterwards.',
    points: [
      { title: 'Auto delete', text: 'Delete swear words, odd characters, or words and phrases of your own. Every rule has its own channels, delay and warning.' },
      { title: 'Autoban', text: 'Checks the age, avatar and name of accounts as they join. You choose how many signs are needed, and whether to ban, kick or time out.' },
      { title: 'Logging', text: 'Deleted and edited messages, joins, bans, role changes and more, in the channels you choose.' },
      { title: 'Commands', text: 'Ban, kick, time out, give roles, and delete up to 100 messages at once with /admin.' },
      { title: 'Warnings', text: 'Tell members why their message is gone, in a message that removes itself.' },
      { title: 'Staff are left alone', text: 'Message rules skip everyone with a moderation permission.' },
    ],
    steps: [
      ADD,
      dashboard('Auto delete'),
      'Press "New rule", choose what to filter and where, and save.',
      'Open Autoban to choose the signs of a spam account and what happens to it.',
      'Open Logging and choose a channel for your logs.',
    ],
    cost: `Free, with up to ${MAX_RULES} auto delete rules. Only regex filters need Tutla Premium.`,
    faq: [
      { question: 'Who can use the moderation commands?', answer: 'Members with the matching Discord permission, such as Ban Members for /admin ban. Their highest role also has to be above the one of the person they act on.' },
      { question: 'Can a rule apply to one channel only?', answer: 'Yes. Choose the channels of a rule, or leave them empty for the whole server.' },
      { question: 'Will autoban remove real people?', answer: 'It can, if you are strict. Ask for more than one sign, use a timeout instead of a ban to start with, and have it report to a channel.' },
    ],
    commands: ['admin', 'logging'],
    related: ['tickets', 'levels', 'applications'],
  },
  'reaction-roles': {
    description: 'Free Discord reaction roles with buttons, menus or emoji reactions. Let members pick any number of roles or only one. Set up on a web dashboard.',
    intro: 'Let members choose their own roles: colours, pronouns, pings or games. They press a button, use a menu or react with an emoji.',
    points: [
      { title: 'Buttons, menus or reactions', text: 'Use whichever fits. Menus keep long lists of roles short.' },
      { title: 'Any number, or only one', text: 'Let members collect roles, or switch from one to another, like with name colours.' },
      { title: 'Your own message', text: 'Design the message above the roles in the embed editor.' },
      { title: 'Autoroles', text: 'Give roles to everyone who joins, with separate ones for bots.' },
    ],
    steps: [
      ADD,
      dashboard('Reaction roles'),
      'Press "New role message", choose a channel, and add the roles with their emojis.',
      'Choose buttons, a menu or reactions, and save.',
    ],
    cost: `Free. A server can have ${MAX_ROLE_MESSAGES} role messages with 25 roles each, or 20 when members use reactions, which is the most Discord allows.`,
    faq: [
      { question: "Why can't I choose some roles?", answer: "Discord only lets a bot give roles below its own. Move Tutla Assistant's role higher in your server settings." },
      { question: 'Can members remove a role again?', answer: 'Yes, by pressing the button again. You can also make roles permanent once chosen.' },
    ],
    commands: [],
    related: ['levels', 'embeds', 'applications'],
  },
  giveaways: {
    description: `Free Discord giveaway bot. Members enter with a button, winners are drawn on time, and you can require a role, pick up to ${MAX_WINNERS} winners and reroll.`,
    intro: 'Start a giveaway with one command. Members enter with a button, and the bot draws the winners when the time is up.',
    points: [
      { title: 'One button to enter', text: 'The message shows how many people joined and when it ends.' },
      { title: 'For some roles only', text: 'Ask for a role to enter. It is checked again when the winners are drawn.' },
      { title: 'Fair draws', text: 'Winners are drawn at random, and only from members who are still in the server.' },
      { title: 'Reroll and end early', text: 'Draw again if somebody does not answer, or end a giveaway before its time.' },
    ],
    steps: [
      ADD,
      'Run /giveaway start and fill in the prize, the time and the number of winners.',
      'Or open Giveaways in the dashboard on this site and press "New giveaway".',
    ],
    cost: `Free. A server can have ${MAX_RUNNING} giveaways running at once, each with up to ${MAX_WINNERS} winners and up to 60 days long.`,
    faq: [
      { question: 'What if a winner leaves the server?', answer: 'Members who left before the draw cannot win. If somebody leaves afterwards, reroll to draw another winner.' },
      { question: 'Do giveaways survive a restart of the bot?', answer: 'Yes. Giveaways and their entries are saved.' },
    ],
    commands: ['giveaway'],
    related: ['levels', 'embeds', 'reaction-roles'],
  },
  embeds: {
    description: 'Free Discord embed builder with a live preview. Design embeds on the web or in Discord, add variables, save them and post them in any channel.',
    intro: 'Make rules, announcements and welcome messages that look good. Edit on the web or right in Discord, and see the result as you type.',
    points: [
      { title: 'Live preview', text: 'See the message the way Discord will show it while you write.' },
      { title: 'Variables', text: 'Write ${user.name} or ${server.name}, and the bot fills in the right name.' },
      { title: 'Save and reuse', text: 'Keep embeds for later and post them in any channel.' },
      { title: 'Works with everything', text: 'Use the same editor for tickets, forms, role messages, welcome messages, levels and auto responses.' },
    ],
    steps: [
      ADD,
      'Run /embed create to open the editor in Discord, or open Embeds in the dashboard on this site.',
      'Fill in the title, text, colour, pictures and fields.',
      'Send it to a channel, or save it for later.',
    ],
    cost: `Free. A server can save ${MAX_EMBEDS} embeds, with up to ${LIMITS.fields} fields each.`,
    faq: [
      { question: 'How long can an embed be?', answer: `Discord allows ${LIMITS.total.toLocaleString('en')} characters in an embed, of which ${LIMITS.description.toLocaleString('en')} in the description.` },
      { question: 'Can I change a saved embed?', answer: 'Yes, with /embed edit or in the dashboard.' },
    ],
    commands: ['embed'],
    related: ['tickets', 'reaction-roles', 'giveaways'],
  },
  'image-studio': {
    description: `Edit images in Discord with ${OPS.length} tools: crop, resize, blur, deep-fry, captions, memes and more. Works in any server or DM, with undo.`,
    intro: 'A full image editor inside a Discord message. Open a picture with /studio open and edit it with buttons, without leaving the chat.',
    points: [
      { title: 'Edit', text: 'Crop, resize, rotate, flip, round the corners, or change brightness, contrast and colours.' },
      { title: 'Effects', text: 'Blur, pixelate, sharpen, sepia, vignette, and deep-fry for the memes.' },
      { title: 'Add', text: 'Put captions, meme text, speech bubbles, shapes, borders and watermarks on a picture.' },
      { title: 'Undo', text: 'Go back a step, or start over with the original.' },
      { title: 'Works anywhere', text: 'Add the bot to your own account to use the studio in every server, DM and group chat.' },
      { title: 'One command for one edit', text: 'Know what you want? /studio effect deepfry does it in one go.' },
    ],
    steps: [
      'Add Tutla Assistant to your account or your server.',
      'Run /studio open and attach a picture.',
      'Choose a section from the menu, then press the edit you want.',
      'Press Done when you like it.',
    ],
    cost: `${OPS.length - premiumTools.length} of the ${OPS.length} tools are free. These need Tutla Premium: ${premiumTools.join(', ')}.`,
    faq: [
      { question: 'Does it work where the bot is not a member?', answer: 'Yes. Add it to your Discord account instead of a server, and /studio works in every chat.' },
      { question: "Can others edit my picture?", answer: 'No. The buttons only work for the person who opened it. Others can open their own.' },
    ],
    commands: ['studio', 'caption', 'bubble', 'color', 'colorblind'],
    related: ['embeds', 'music', 'giveaways'],
  },
  music: {
    description: 'Discord music bot with search, playlists, a queue, loop and shuffle, and buttons for everyone who is listening. Part of Tutla Premium.',
    intro: 'Play songs, albums and playlists in your voice channel. Search by name or paste a link, and everyone listening can use the buttons.',
    points: [
      { title: 'Search or paste a link', text: 'Suggestions appear as you type the name of a song.' },
      { title: 'Queue', text: 'See what comes next, shuffle it, or take songs out.' },
      { title: 'Loop', text: 'Repeat one song or the whole queue.' },
      { title: 'Buttons', text: 'Pause, skip and stop from the message of the player. Only people in the voice channel can use them.' },
    ],
    steps: [
      ADD,
      'Run /connect to link your Tutla account, which needs Tutla Premium.',
      'Join a voice channel and run /player play with the name of a song.',
    ],
    cost: `The music player needs Tutla Premium. The queue holds up to ${MAX_QUEUE} songs.`,
    faq: [
      { question: 'Does everyone need Premium?', answer: 'The person who runs a /player command does. Everyone in the voice channel can listen and use the buttons.' },
      { question: 'When does the bot leave?', answer: 'After 3 minutes with nothing to play or nobody listening, or when you run /player stop.' },
    ],
    commands: ['player'],
    related: ['image-studio', 'levels', 'giveaways'],
  },
}

/** The feature a command belongs to. */
export const featureOf = (command: string) => (Object.keys(CONTENT) as FeatureSlug[]).find((slug) => CONTENT[slug].commands.includes(command))
