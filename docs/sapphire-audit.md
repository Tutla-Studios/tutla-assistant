# Sapphire, compared

Read from Sapphire's documentation (docs.sapph.xyz) on 2026-12-25: Moderation, Cases, Punish Settings, Immune Roles, Auto Moderation, Advanced AutoMod, Join Guard, Commands, Messages, General Settings, Logging, Appeals, Welcome Messages, Join Roles, Role Connections and Social Notifications. AI AutoMod is left out on purpose.

✅ the same or better · 🟡 partly · ❌ missing

## Moderation

| Sapphire | Tutla Assistant | |
| --- | --- | --- |
| ban, kick, mute, warn with duration and reason | `/mod`, `!!ban 7d spam` | ✅ |
| Softban, notes | `!!softban`, `!!note` | ✅ (Sapphire has no softban) |
| unban, unmute, unwarn | `!!unban`, `!!unmute`, `!!pardon` (one case) | 🟡 no "close all warns of a user" |
| Review a punishment in a modal first (`-r`, "always review") | — | ❌ |
| massban, masskick, massmute, masswarn | — | ❌ |
| nameban/kick/mute/warn (everyone whose name has …) | — | ❌ |
| timeban/kick/mute/warn (accounts created or joined … ago) | — | ❌ |
| Cases with ID, type, user, reason, duration, author | ModCase, Cases tab | ✅ |
| Proof set by a moderator, `setproof` | Evidence from the replied message only | 🟡 no command to set it later |
| Verified proof (the user's last message) | Replied message | 🟡 not when there's no reply |
| Moderator notes on a case | — | ❌ |
| Last 5 messages of the user per channel; deleted messages cached for 30 minutes | — | ❌ |
| caseinfo, caselist, caseupdate (reason, time), caseclose, casedelete | `case`, `cases`, `reason`, `duration`, `pardon`; delete on the dashboard | ✅ |
| Cases page: filter, mass edit/close/delete | Search and filters; one at a time | 🟡 no mass edit |
| Link case view with another server | — | ❌ |
| Default reason and default duration per punishment type | One default mute length | 🟡 |
| Audit log reason template (`${authortag}`…) | Fixed "moderator: reason" | 🟡 |
| Force reason | "A reason is needed" (all types) | 🟡 not per type |
| Delete the proof message after punishing | — | ❌ |
| Reply to a message to punish its author | ✅ | ✅ |
| Confirm when the user has a recent open case | — | ❌ |
| Several active mutes at once | One mute at a time per case | 🟡 |
| Timeouts longer than 28 days, renewed automatically | Mute role instead | 🟡 no renewal |
| Log expired punishments | Cases end silently | ❌ |
| Immune roles: global, or per bans/kicks/mutes/warns | Protected roles (all types) | 🟡 not per type |
| Role hierarchy on/off | Always on, plus staff rank | 🟡 not optional |
| DM on punish and unpunish, per type, also for other bots | Per type; manual Discord actions too | ✅ |
| Privacy: hide author/proof in DMs and replies | — | ❌ |
| Predefined reasons with short names | "Reasons by short name" | ✅ |
| lock, unlock, lockall, unlockall, setslowmode | — | ❌ |
| purge by count, time, until or between messages, by user; purge pinned on/off | `/mod purge` by count, skip/focus user | 🟡 |
| userinfo, roleinfo, warns, usernotes | `/userinfo`, `!!cases`, notes as cases | 🟡 no roleinfo |
| User reports: `report`, accept/ignore buttons, blacklist | — | ❌ |
| assignrole/removerole for several roles and users, createrole, editrole, rules so others may use them | `/mod role` (one role, one member) | 🟡 |
| Appeals through appeal.gg, with chat | DM button and modal, staff answer with buttons | 🟡 no web page or chat |

## Auto moderation

| Sapphire | Tutla Assistant | |
| --- | --- | --- |
| Spam, repeated messages, mentions, attachments, emojis, lines, capitals, zalgo, words, links, invites | Automod modules | ✅ |
| Channel spam (the same across channels) | — | ❌ |
| Characters (too long) | — | ❌ |
| Polls | — | ❌ |
| Special channels (only images, videos, emojis …) | — | ❌ |
| Warns (too many warnings) | Punishment rules | ✅ |
| Several conditions per rule (≥3 in 5s → delete, ≥6 in 5s → mute) | One threshold per module, plus escalation | 🟡 |
| Word groups, each with its own actions | One word list | 🟡 |
| Include/exclude roles and channels per condition | Per module | 🟡 |
| Actions: report to moderators, add role, send DM, send message | Delete, notify, warn, mute, kick, ban | 🟡 |
| Discord's AutoMod follow-up actions | "After Discord's AutoMod" | ✅ |
| Join Guard: account age (range), default avatar, generated names (4 patterns), name contains | Autoban | 🟡 check the generated-name patterns and the age range |
| Join Guard: creation date, guild tags, unverified bots | — | ❌ |
| Join Guard actions: role, DM, case, message, report; log channel | Ban, kick or timeout; report channel | 🟡 |
| Raid detection | Raids | ✅ (Sapphire has none by that name) |
| Delete thread-created system messages | — | ❌ |

## Commands and messages

| Sapphire | Tutla Assistant | |
| --- | --- | --- |
| Prefix, several prefixes, @mention as prefix | One prefix | 🟡 |
| Per command: prefix/slash on or off, aliases, roles, permissions, channels | Commands tab | ✅ |
| Per command: ephemeral, auto delete input/output, auto reply, cooldown | — | ❌ |
| Error messages (not found, wrong usage, no permission, disabled here) on or off | Always shown | ❌ |
| Custom commands with actions | Autoresponder (no actions) | 🟡 |
| Edit every default message, message kits | Moderation, staff and greeting messages | 🟡 |
| Templates: send, edit a sent message, schedule at dates, automate on keywords, sticky | Embeds, auto messages, autoresponder | 🟡 no fixed dates or sticky (check) |
| Buttons and select menus that run actions | Reaction roles, ticket and form buttons | 🟡 |

## Server

| Sapphire | Tutla Assistant | |
| --- | --- | --- |
| Manager roles, advanced permissions per module | Team, staff permissions | ✅ |
| Error log on the dashboard | — | ❌ |
| Dashboard changes log | Staff log for staff and moderation settings | 🟡 |
| Config backups | — | ❌ |
| Date format, duration language | — | ❌ |
| Logging with ignored channels, roles, users, embeds | Logging tab | 🟡 check the ignore lists |
| Welcome: join, leave, boost, role gained/lost; delay; delete after | Welcome & leave | 🟡 check boost and role messages |
| Join roles: delay, wait for rules screening, bot roles, user roles, sync to everyone | Autoroles | 🟡 check |
| Role connections (role X if has A and/or not B) | — | ❌ |
| Social notifications (YouTube, Twitch) | — | ❌ (not moderation) |
| Custom branding (your own bot) | — | ❌ |

## Built after this audit (2026-12-25)

All eight items that were next are done:

1. `/mod channel lock|unlock|lockall|unlockall|slowmode`, and `!!lock`, `!!unlock`, `!!lockall`, `!!unlockall`, `!!slowmode`. Roles to lock, channels for lockall, threads, reactions and messages are set in Moderation settings.
2. Reports: `!!report`, the apps "Report message" and "Report member", a channel with Warn, Mute, Ban, Accept and Ignore buttons, a role to ping, a cooldown, `!!reportblock`, and a Reports tab for admins and staff.
3. `/mod mass ban|kick|mute|warn` by IDs, a word in names, account age or join time, and `!!massban`, `!!nameban`, `!!timeban` (and for kick, mute and warn), always confirmed first.
4. Case notes (`!!casenote`), proof (`!!proof`, `!!setproof`), and the member's last 5 messages per channel plus what they deleted in the last 30 minutes, saved with each case. Their last message is the evidence when there is no other.
5. Automod: channel spam, long messages, polls, special channels, word groups with their own actions, stronger steps per module, and the actions report, give a role and send a message.
6. For each kind of punishment: a default reason and length, a reason that is needed, immune roles, and a check in a form first. `-r` after a text command does the same. Role order can be turned off. Also: delete the proof message, say when a case ends, and what members see (moderator, evidence).
7. Join guard: an age range, creation dates, the four generated-name patterns, server tags, unverified bots, and the actions role, message, warn and case.
8. Per command rule: cooldown, delete the command and the answer after seconds, and answers only they see. Errors of text commands can be turned off one by one. Also `!!clearwarns`.

Still not done, and less important: links to cases of other servers, an error log on the dashboard, config backups, date formats, role connections, social notifications, custom branding, and asking before punishing someone with a recent open case.
