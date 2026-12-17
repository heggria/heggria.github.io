import type { APIContext } from 'astro'
import { getCollection } from 'astro:content'
import {
  dateOnly,
  postDisplayDescription,
  postDisplayTitle,
  postLang,
  published,
  rssOrder,
  yearOf,
} from '../lib/posts'
import { siteOrigin } from '../lib/site'

export async function GET(context: APIContext) {
  const origin = siteOrigin(context.site)
  const posts = (await getCollection('posts')).filter(published).sort(rssOrder)

  const flagships = posts.filter(p => postLang(p) === 'en')
  const agentNotes2026 = posts.filter(p => postLang(p) === 'zh' && yearOf(p) >= 2026)
  const recent2026 = [...flagships, ...agentNotes2026]
  const legacyArchive = posts.filter(p => yearOf(p) < 2026)
  const approxFullKiB = Math.round(
    (recent2026.reduce((sum, p) => sum + Buffer.byteLength(p.body ?? '', 'utf8') + 380, 2600)) / 1024,
  )

  const lines: string[] = [
    '# Heggria',
    '',
    '> Software engineer in Silicon Valley, CA, core developer at OpenDesign, and creator of taskflow. I write production software together with AI coding agents and publish empirical notes on agent verification, workflow runtimes, and engineering boundaries.',
    '',
    '## Author & Links',
    '',
    `- [About Heggria](${origin}about/): Background, engineering approach, and contact links`,
    `- [Work & Projects](${origin}work/): OpenDesign and taskflow overview`,
    `- [Full LLM Context (2026 Focused)](${origin}llms-full.txt): Complete profile, project summaries, and all ${recent2026.length} essays and agent notes from 2026 (~${approxFullKiB} KiB)`,
    `- [RSS Feed](${origin}rss.xml): Original writing feed`,
    '- [GitHub](https://github.com/heggria): Public repositories and profile',
    '- [X (@heggriabu)](https://x.com/heggriabu): Engineering notes and threads',
    '- [npm (@heggria)](https://www.npmjs.com/~heggria): Published taskflow packages',
    '',
    '## Projects',
    '',
    `- [OpenDesign](https://github.com/nexu-io/open-design): Open-source, local-first AI design workspace (110k+ GitHub stars). Heggria is one of its core developers.`,
    `- [taskflow v1.0](${origin}work/taskflow/): Declarative workflow runtime for coding agents (TypeScript, MIT). No longer maintained. Explicit step graphs, typed effects, resume, replay, and incremental recompute across six agent hosts. [Documentation](${origin}taskflow/) | [Source](https://github.com/heggria/taskflow) | [Interactive Lab](${origin}lab/)`,
    '',
    '## Flagship Essays (English)',
    '',
    ...flagships.map(p => {
      const mdUrl = `${origin}writing/${p.id}.md`
      const htmlUrl = `${origin}writing/${p.id}/`
      return `- [${postDisplayTitle(p)}](${mdUrl}) ([HTML](${htmlUrl}), ${dateOnly(p.data.date, postLang(p))}): ${postDisplayDescription(p)}`
    }),
    '',
    '## 2026 Agent Engineering Notes (Chinese)',
    '',
    ...agentNotes2026.map(p => {
      const mdUrl = `${origin}writing/${p.id}.md`
      const htmlUrl = `${origin}writing/${p.id}/`
      return `- [${postDisplayTitle(p)}](${mdUrl}) ([HTML](${htmlUrl}), ${dateOnly(p.data.date, postLang(p))}, zh): ${postDisplayDescription(p)}`
    }),
    '',
    '## Optional',
    '',
    'Earlier Chinese frontend and developer setup notes (2022–2024), kept intact as originally written:',
    '',
    ...legacyArchive.map(p => {
      const mdUrl = `${origin}writing/${p.id}.md`
      const htmlUrl = `${origin}writing/${p.id}/`
      return `- [${p.data.title}](${mdUrl}) ([HTML](${htmlUrl}), ${dateOnly(p.data.date, postLang(p))}, zh)`
    }),
    '',
  ]

  return new Response(lines.join('\n'), {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  })
}
