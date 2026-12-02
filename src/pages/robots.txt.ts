import type { APIContext } from 'astro'
import { siteOrigin } from '../lib/site'

const AI_SEARCH_BOTS = [
  'OAI-SearchBot',
  'ChatGPT-User',
  'PerplexityBot',
  'Perplexity-User',
  'Claude-SearchBot',
  'Claude-User',
  'DuckAssistBot',
]

const AI_TRAINING_BOTS = [
  'GPTBot',
  'ClaudeBot',
  'Google-Extended',
  'Applebot-Extended',
  'CCBot',
]

const DISALLOW_PATHS = [
  '/pagefind/',
  '/taskflow/_next/',
  '/taskflow/dev/',
]

function ruleBlock(agents: string[]): string {
  return [
    ...agents.map(a => `User-agent: ${a}`),
    'Allow: /',
    ...DISALLOW_PATHS.map(p => `Disallow: ${p}`),
  ].join('\n')
}

export function GET(context: APIContext) {
  const origin = siteOrigin(context.site)
  const body = [
    '# Default crawler rules',
    ruleBlock(['*']),
    '',
    '# AI search and citation crawlers (explicitly allowed)',
    ruleBlock(AI_SEARCH_BOTS),
    '',
    '# Foundation model training crawlers (explicitly allowed)',
    ruleBlock(AI_TRAINING_BOTS),
    '',
    `Sitemap: ${origin}sitemap-index.xml`,
    `Sitemap: ${origin}taskflow/sitemap.xml`,
    '',
  ].join('\n')

  return new Response(body, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  })
}
