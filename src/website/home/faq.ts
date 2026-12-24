/** The questions at the end of the homepage. Also in its structured data, so it is not in home.tsx, which runs in the browser. */
export const FAQ = [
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
