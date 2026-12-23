import { defineCommand, slash, required } from '@/bot/command'
import { field, infoEmbed, num, when } from '@/bot/helpers/embeds'
import { CommandError } from '@/bot/helpers/errors'

export default defineCommand({
  category: 'Computing',
  help: 'Looks up a GitHub repository.',
  data: slash('github', 'Get a github repo')
    .addStringOption(required('repository', 'Repository name'))
    .addStringOption(required('owner', 'Repository owner')),

  async execute(ctx) {
    const repo = ctx.options.getString('repository', true)
    const owner = ctx.options.getString('owner', true)
    const res = await fetch(
      `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`,
      { headers: { 'User-Agent': 'tutla-assistant', Accept: 'application/vnd.github.v3+json' } },
    )
    if (res.status === 404) throw new CommandError(`There's no public repository \`${owner}/${repo}\`.`)
    if (!res.ok) throw new CommandError(`GitHub didn't answer (HTTP ${res.status}). Try again in a minute.`)
    const r = (await res.json()) as any
    const embed = infoEmbed(r.full_name)
      .setURL(r.html_url)
      .setThumbnail(r.owner.avatar_url)
      .addFields(
        field('Stars', num(r.stargazers_count)),
        field('Forks', num(r.forks_count)),
        field('Open issues', num(r.open_issues_count)),
        field('Watchers', num(r.subscribers_count)),
        field('Language', r.language),
        field('License', r.license?.name ?? 'None'),
        field('Default branch', r.default_branch),
        field('Size', `${num(r.size)} KB`),
        field('Created', when(r.created_at), false),
        field('Last push', when(r.pushed_at), false),
      )
    if (r.description) embed.setDescription(r.description.slice(0, 4000))
    if (r.topics?.length) embed.addFields(field('Topics', r.topics.join(', '), false))
    await ctx.reply({ embeds: [embed] })
  },
})
