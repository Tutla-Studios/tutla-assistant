# Tutla Assistant

A free, open source Discord bot for your server and for you: staff management, moderation with cases, tickets, applications, levels, moderation, reaction roles, giveaways, embeds, image editing, music, AI, games and more. Server features are set up on a web dashboard.

**[Website](https://assistant.tutla.net)** · [Features](https://assistant.tutla.net/features) · [Commands](https://assistant.tutla.net/commands) · [Guides](https://assistant.tutla.net/guides) · [Discord server](https://discord.tutla.net)

## Features

- [Staff management](https://assistant.tutla.net/features/staff-management): points, a staff ladder with promotions, quotas, leave, shifts, reviews and a page for every staff member (Tutla Premium)
- [Tickets](https://assistant.tutla.net/features/tickets) in private threads or channels, with transcripts
- [Applications and forms](https://assistant.tutla.net/features/applications), accepted or rejected with a button
- [Levels](https://assistant.tutla.net/features/levels) for chat and voice, with rank cards and role rewards
- [Moderation](https://assistant.tutla.net/features/moderation): cases and warnings (`!!warn` as a reply keeps the message as evidence), reports, channel locking, mass actions, punishment rules, appeals, automod, raid protection, a join guard, auto delete and logging
- [Reaction roles](https://assistant.tutla.net/features/reaction-roles) with buttons, menus or reactions
- [Giveaways](https://assistant.tutla.net/features/giveaways) with role requirements and rerolls
- [Embed builder](https://assistant.tutla.net/features/embeds) with variables and a live preview
- [Image studio](https://assistant.tutla.net/features/image-studio), an image editor inside Discord
- [Music](https://assistant.tutla.net/features/music) in voice channels, with DJ roles and a blacklist (Tutla Premium)
- Support messages: saved answers staff send with `/support` or `!!support rules @member`

## Running it yourself

You need Docker and a Discord application.

```bash
cp .env.example .env   # fill in the values, every one is explained there
npm run docker:up      # starts the bot, the website, PostgreSQL and Redis
npm run docker:logs
```

The website is on http://localhost:3000. The bot and the website are one Next.js app: the bot starts with the server, from `src/instrumentation.ts`.

### Trying the dashboard without Discord

```bash
docker compose up -d postgres redis
npm run dev:demo
```

This starts only the website, with a made-up server called Cozy Corner. It has sample staff, a ladder, cases, support messages and a music blacklist, and they are made again each time it starts. Open http://localhost:3000/demo to choose who you are: the owner, a team member, a moderator or a helper. Saving goes to your local database. Anything that would send to Discord fails, because the bot is off. The demo never runs in production.

| Folder | What is in it |
| --- | --- |
| `src/systems` | One folder for each system, like tickets, levels or music, with everything about it |
| `src/systems/shared` | What the systems of a server have in common |
| `src/commands` | The small commands, in a folder for each category |
| `src/bot` | Starting the bot, its events, the list of commands, and helpers |
| `src/app` | The addresses of the website, as Next.js needs them |
| `src/website` | What is on those pages, and the frame of the dashboard |
| `src/lib` | Accounts, the database, messages and other things both the bot and the website use |
| `prisma` | The database |

The files in a system's folder have the same names everywhere. Most have only some of them:

| File | What is in it |
| --- | --- |
| `<system>.ts` | What the bot does, with its events, timers and buttons at the end |
| `types.ts` | What is stored. Also used in the browser |
| `save.ts` | Checking and saving changes |
| `command.ts`, `commands/` | Its slash commands |
| `tab.tsx` | Its tab on the dashboard |
| `actions.ts` | What that tab can ask the server to do |

### Adding things

- **A command**: make a file with `export default defineCommand({ … })`, and add it to the list in `src/bot/commands.ts`. `slash()`, `subcommand()`, `named()` and `required()` in `src/bot/command.ts` make its options. Discord allows 100 commands, and there are 100: add a subcommand to one that fits instead.
- **A text command** (`!!warn`): give the command a `prefix` entry. `src/bot/prefix.ts` finds it, runs the same checks as for slash commands, and applies the server's prefix, aliases and command rules. `src/bot/helpers/args.ts` reads members, replies and lengths like `1d12h`.
- **Who may use it**: `staffPermission` in a command's metadata lets staff roles with that permission use it, as well as members with its Discord `permissions`. `premium: 'server'` needs Tutla Premium for the server instead of the user.
- **Answers**: `src/bot/helpers/replies.ts` has private replies, buttons, rows and files. Throw a `CommandError` to tell the user what is wrong.
- **Something the bot does by itself**: put its events, timers and buttons in `defineSystem({ … })`, and add the system to `src/bot/systems.ts`. They run in the order of that list.
- **Something a server can set up**: `src/systems/shared/save.ts` saves and deletes it, and `src/systems/shared/input.ts` has the checks.
- **A dashboard tab**: `useForm()` or `useItemForm()` in `src/website/dashboard/form.ts` keeps what is being edited: `<Input label="Name" {...form.text('name')} />`. Add the tab to the list in `server-panel.tsx`.

After changing `prisma/schema.prisma`, run `npm run db:migrate`.

## Guides

The guides on [assistant.tutla.net/guides](https://assistant.tutla.net/guides) are posts on the [Tutla blog](https://tutla.net/blog). The website finds them by their tags and links to them, so nothing has to change here to add one.

1. Write a post in the editor on tutla.net.
2. Under Tags, press **Assistant guide**. It adds the two tags a guide needs: `guide` and `tutla-assistant`.
3. Optionally, add the tag of a feature to also show the guide on the page of that feature: `staff-management`, `tickets`, `applications`, `levels`, `moderation`, `reaction-roles`, `giveaways`, `embeds`, `image-studio` or `music`.
4. Publish it. It is on the website within 10 minutes.

## Search engines

- `pageMeta()` in `src/lib/site/seo.ts` makes the title, description, canonical address and link preview of a page. Use it on every public page. In development it warns when the title is over 60 characters (with ` · Tutla Assistant`) or the description over 160.
- `pageData()` next to it makes the structured data of a page: its breadcrumbs, the pages it lists and its questions. Put it in `<JsonLd>`. The homepage describes the site, the bot and Tutla, and every other page points to them.
- `/llms.txt` sums up the features, commands and guides for AI assistants. It is made from the same lists, so it doesn't need changing.
- Set `GOOGLE_SITE_VERIFICATION` and `BING_SITE_VERIFICATION` to verify the site in Google Search Console and Bing Webmaster Tools, then submit `/sitemap.xml` in both.
- Pages for people who are signed in have `robots: NOINDEX`.
- Features are listed in `src/website/features/list.ts`, and their text is in `content.ts` next to it. A new one also needs its tag in `QuickTags.tsx` of the tutla.net repository.
- Every command gets a page from its own description and options. Commands in the Fun and Bot categories are kept out of search results.
- `NEXT_PUBLIC_BASE_URL` has to be the public address of the website, or the sitemap and canonical addresses are wrong.
