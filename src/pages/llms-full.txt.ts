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
  const posts = (await getCollection('posts'))
    .filter(p => published(p) && yearOf(p) >= 2026)
    .sort(rssOrder)

  const sections: string[] = [
    '# Heggria — Full Context (2026 Focused)',
    '',
    `Source: ${origin}`,
    `Index: ${origin}llms.txt`,
    '',
    '## Author Profile',
    '',
    'Heggria is a software engineer living in Silicon Valley, CA (previously Shenzhen, Beijing and Shanghai) and one of the core developers at OpenDesign (https://github.com/nexu-io/open-design), writing primarily TypeScript, Go, and Python.',
    '',
    'Heggria writes code with AI agents in a separate Git worktree for each task. Heggria uses Codex for most coding tasks and Claude Code for others. Heggria uses Antigravity (Gemini) mainly for review and research. CI runs on pull requests. Heggria decides what ships and takes responsibility for it.',
    '',
    'Public profiles:',
    `- Website: ${origin}`,
    '- GitHub: https://github.com/heggria',
    '- X: https://x.com/heggriabu',
    '- npm: https://www.npmjs.com/~heggria',
    '- Bilibili: https://space.bilibili.com/20296120',
    '',
    '## Projects',
    '',
    '### OpenDesign',
    '- URL: https://github.com/nexu-io/open-design',
    '- Role: Core developer',
    '- Summary: An open-source, local-first AI design workspace with 110k+ stars on GitHub.',
    '',
    '### taskflow (v1.0, no longer maintained)',
    `- Case study: ${origin}work/taskflow/`,
    `- Documentation: ${origin}taskflow/`,
    `- Interactive lab: ${origin}lab/`,
    '- Repository: https://github.com/heggria/taskflow (TypeScript, MIT)',
    '- Summary: Declarative workflow runtime for coding agents. Moves multi-step runs out of ephemeral chat history into an explicit DAG and run ledger so steps can be inspected, resumed after interruption, and incrementally recomputed when inputs change.',
    '- Stated boundaries: v1.0 ships a Control Plane with CLI, MCP, and a local WebUI across six agent hosts (Pi, Codex, Claude Code, OpenCode, Grok, Hermes). Transport uses Unix sockets (Windows named pipes are not officially supported yet), and path constraints are not an OS sandbox.',
    '',
    '## Published 2026 Essays & Agent Engineering Notes',
    '',
  ]

  for (const post of posts) {
    const lang = postLang(post)
    const htmlUrl = `${origin}writing/${post.id}/`
    const mdUrl = `${origin}writing/${post.id}.md`
    sections.push('---', '')
    sections.push(`### ${postDisplayTitle(post)}`)
    if (post.data.title_en && post.data.title !== post.data.title_en) {
      sections.push(`Original title: ${post.data.title}`)
    }
    sections.push(`Date: ${dateOnly(post.data.date, lang)}`)
    sections.push(`Language: ${lang === 'zh' ? 'zh-CN' : 'en'}`)
    sections.push(`URL: ${htmlUrl}`)
    sections.push(`Markdown: ${mdUrl}`)
    if (post.data.tags.length > 0) {
      sections.push(`Tags: ${post.data.tags.join(', ')}`)
    }
    sections.push(`Summary: ${postDisplayDescription(post)}`)
    sections.push('', (post.body ?? '').trim(), '')
  }

  sections.push(
    '---',
    '',
    `For 11 earlier Chinese frontend and developer setup notes (2022–2024), see the Optional section of ${origin}llms.txt.`,
    '',
  )

  return new Response(sections.join('\n'), {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  })
}
