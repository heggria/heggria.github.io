#!/usr/bin/env node
import fs from 'node:fs'
import path from 'node:path'

const distDir = path.resolve(process.argv[2] || 'dist')
const postsDir = path.resolve('src/content/posts')
const siteOrigin = 'https://heggria.github.io/'

const errors = []
const fail = (msg) => errors.push(msg)

function read(rel) {
  const full = path.join(distDir, rel)
  if (!fs.existsSync(full)) {
    fail(`Missing required build output: ${rel}`)
    return null
  }
  return fs.readFileSync(full, 'utf8')
}

function scanSourcePosts() {
  const published = []
  const drafts = []
  for (const name of fs.readdirSync(postsDir)) {
    if (!/\.mdx?$/.test(name)) continue
    const text = fs.readFileSync(path.join(postsDir, name), 'utf8')
    const fm = text.match(/^---\n([\s\S]*?)\n---/)?.[1] || ''
    const base = name.replace(/\.mdx?$/, '')
    const slug = base.toLowerCase().replace(/[^a-z0-9_-]+/g, '')
    const isDraft = /^draft:\s*true\s*$/m.test(fm)
    const dateRaw = fm.match(/^date:\s*(.+)$/m)?.[1]?.trim().replace(/^['"]|['"]$/g, '') || ''
    const year = Number(dateRaw.slice(0, 4)) || 0
    if (isDraft) drafts.push({ base, slug })
    else published.push({ base, slug, year })
  }
  return { published, drafts }
}

const { published, drafts } = scanSourcePosts()
const publishedSlugs = new Set(published.map(p => p.slug))
const published2026 = published.filter(p => p.year >= 2026)
const legacyPosts = published.filter(p => p.year < 2026)

// True red-line patterns (intentionally avoids false positives on public 2023 mac-config.md)
const REDLINE_PATTERNS = [
  { name: 'API/token secret', re: /\b(sk-[A-Za-z0-9]{20,}|ghp_[A-Za-z0-9]{20,}|gho_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|xox[bp]-[A-Za-z0-9-]{10,}|AKIA[0-9A-Z]{16}|AGE-SECRET-KEY-1[A-Z0-9]+)\b/ },
  { name: 'Private key block', re: /-----BEGIN [A-Z ]+ PRIVATE KEY-----/ },
  { name: 'Company internal domain/id', re: /(powerformer\.net|inner\.nexu|spark\.nexu|refly\.ai|minimaxi\.com|larksuite\.com|vela-skills|looper-reviewer|open-design-crew|murmurant|\b(?:OPEND|ORBIT|INFRA|MURMURANT)-\d+\b)/i },
  { name: 'Unreleased project name (case-sensitive)', re: /\b(Baton|Stir)\b/ },
  { name: 'Unreleased internal tool name', re: /\b(gtrain|arkvane|novix-egress)\b/i },
  { name: 'Private infra/host/path/family', re: /(\.ts\.net\b|\/Users\/heggria\b|192\.168\.88\.|t3spouse|spouse-mac|\b(?:la-relay|ny-relay|sh-ix-entry|la-home-exit|gcp-oregon)\b)/i },
  { name: 'AI attribution', re: /Co-Authored-By:/i },
]

function scanRedlines(label, text) {
  for (const { name, re } of REDLINE_PATTERNS) {
    const m = text.match(re)
    if (m) fail(`Red-line match (${name}) in ${label}: ${m[0]}`)
  }
}

// 1. Deleted dead asset check
if (fs.existsSync(path.join(distDir, 'avatar.png'))) {
  fail('Unused dist/avatar.png must not exist')
}

// 2. robots.txt checks
const robots = read('robots.txt')
if (robots) {
  for (const req of [
    `Sitemap: ${siteOrigin}sitemap-index.xml`,
    `Sitemap: ${siteOrigin}taskflow/sitemap.xml`,
    'User-agent: OAI-SearchBot',
    'User-agent: ChatGPT-User',
    'User-agent: PerplexityBot',
    'User-agent: Claude-SearchBot',
    'User-agent: GPTBot',
    'User-agent: ClaudeBot',
    'Disallow: /pagefind/',
    'Disallow: /taskflow/_next/',
    'Disallow: /taskflow/dev/',
  ]) {
    if (!robots.includes(req)) fail(`robots.txt missing: ${req}`)
  }
  scanRedlines('robots.txt', robots)
}

// 3. Sitemap checks
const smIndex = read('sitemap-index.xml')
const sm0 = read('sitemap-0.xml')
if (smIndex && /<lastmod>[^<]*T\d{2}:\d{2}/.test(smIndex)) {
  fail('sitemap-index.xml contains time-of-day timestamp in <lastmod>')
}
if (sm0) {
  const urls = [...sm0.matchAll(/<url>([\s\S]*?)<\/url>/g)].map(m => m[1])
  const expectedCount = 6 + published.length
  if (urls.length !== expectedCount) {
    fail(`sitemap-0.xml URL count ${urls.length} != expected ${expectedCount}`)
  }
  for (const u of urls) {
    const loc = u.match(/<loc>([^<]+)<\/loc>/)?.[1] || ''
    const lm = u.match(/<lastmod>([^<]+)<\/lastmod>/)?.[1] || ''
    if (!/^\d{4}-\d{2}-\d{2}$/.test(lm)) {
      fail(`sitemap-0.xml invalid/non-date-only <lastmod> "${lm}" for ${loc}`)
    }
    if (/\/(daily|search|posts)(\/|$)/.test(loc)) {
      fail(`sitemap-0.xml must exclude ${loc}`)
    }
    const slugM = loc.match(/\/writing\/([^/]+)\/$/)
    if (slugM && !publishedSlugs.has(slugM[1])) {
      fail(`sitemap-0.xml contains non-published writing URL: ${loc}`)
    }
  }
  scanRedlines('sitemap-0.xml', sm0)
}

// 4. RSS checks (pure midnight GMT pubDate)
for (const rssFile of ['rss.xml', 'daily/rss.xml']) {
  const xml = read(rssFile)
  if (!xml) continue
  const pubDates = [...xml.matchAll(/<pubDate>([^<]+)<\/pubDate>/g)].map(m => m[1])
  for (const pd of pubDates) {
    if (!/00:00:00 GMT$/.test(pd)) {
      fail(`${rssFile} contains non-midnight pubDate (workday time leak): ${pd}`)
    }
  }
  scanRedlines(rssFile, xml)
}

// 5. llms.txt & llms-full.txt checks
const llms = read('llms.txt')
if (llms) {
  for (const req of ['## Flagship Essays (English)', '## 2026 Agent Engineering Notes (Chinese)', '## Optional']) {
    if (!llms.includes(req)) fail(`llms.txt missing section: ${req}`)
  }
  if (/\/daily\//.test(llms)) fail('llms.txt must not reference /daily/')
  if (/T\d{2}:\d{2}/.test(llms)) fail('llms.txt contains T\\d{2}:\\d{2} timestamp')
  for (const d of drafts) {
    if (llms.includes(`/writing/${d.slug}`)) fail(`llms.txt leaks draft slug: ${d.slug}`)
  }
  scanRedlines('llms.txt', llms)
}

const llmsFull = read('llms-full.txt')
if (llmsFull) {
  const bytes = Buffer.byteLength(llmsFull, 'utf8')
  if (bytes < 25000 || bytes > 250000) {
    fail(`llms-full.txt size ${bytes}B outside hard bounds (25KB..250KB)`)
  } else if (bytes > 80000) {
    console.warn(`WARN: llms-full.txt size ${bytes}B exceeds 80KB soft budget; consider moving older posts to ## Optional`)
  }
  if (/\/daily\//.test(llmsFull)) fail('llms-full.txt must not reference /daily/')
  if (/^Date:.*T\d{2}:\d{2}/m.test(llmsFull)) fail('llms-full.txt Date header contains HH:MM')
  for (const p of published2026) {
    if (!llmsFull.includes(`/writing/${p.slug}/`)) fail(`llms-full.txt missing 2026 post: ${p.slug}`)
  }
  for (const leg of legacyPosts) {
    if (llmsFull.includes(`/writing/${leg.slug}/`)) fail(`llms-full.txt diluted by legacy post: ${leg.slug}`)
  }
  for (const d of drafts) {
    if (llmsFull.includes(`/writing/${d.slug}`)) fail(`llms-full.txt leaks draft slug: ${d.slug}`)
  }
  scanRedlines('llms-full.txt', llmsFull)
}

// 6. Markdown endpoints (/writing/<slug>.md)
const writingOutDir = path.join(distDir, 'writing')
const mdFiles = fs.existsSync(writingOutDir)
  ? fs.readdirSync(writingOutDir).filter(f => f.endsWith('.md'))
  : []
if (mdFiles.length !== published.length) {
  fail(`dist/writing/*.md count ${mdFiles.length} != published count ${published.length}`)
}
for (const file of mdFiles) {
  const slug = file.replace(/\.md$/, '')
  if (!publishedSlugs.has(slug)) fail(`Non-published .md endpoint generated: ${file}`)
  const md = read(`writing/${file}`)
  if (!md) continue
  const header = md.match(/^---\n([\s\S]*?)\n---/)?.[1] || ''
  if (!/^date:\s*\d{4}-\d{2}-\d{2}\s*$/m.test(header)) {
    fail(`writing/${file} frontmatter date is not pure YYYY-MM-DD`)
  }
  if (/T\d{2}:\d{2}/.test(header)) {
    fail(`writing/${file} frontmatter leaks HH:MM timestamp`)
  }
  scanRedlines(`writing/${file}`, md)
}
const dailyOutDir = path.join(distDir, 'daily')
if (fs.existsSync(dailyOutDir) && fs.readdirSync(dailyOutDir).some(f => f.endsWith('.md'))) {
  fail('dist/daily/ must not expose .md endpoints')
}

// 7. HTML inspection (JSON-LD, meta, noindex, canonical, time datetime, fonts, SVG dims, FlowLab isolation)
function extractJsonLd(html, label) {
  const matches = [...html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)]
  if (matches.length === 0) {
    fail(`Missing JSON-LD in ${label}`)
    return []
  }
  const graphs = []
  for (const m of matches) {
    try {
      const parsed = JSON.parse(m[1])
      scanRedlines(`${label} JSON-LD`, m[1])
      graphs.push(...(parsed['@graph'] || [parsed]))
    } catch (e) {
      fail(`Invalid JSON-LD in ${label}: ${e.message}`)
    }
  }
  return graphs
}

function walkHtml(dir, out = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name)
    if (ent.isDirectory()) walkHtml(full, out)
    else if (ent.name.endsWith('.html')) out.push(full)
  }
  return out
}

for (const fullHtml of walkHtml(distDir)) {
  const rel = path.relative(distDir, fullHtml)
  const html = fs.readFileSync(fullHtml, 'utf8')
  if (/<time[^>]*datetime="[^"]*T\d{2}:\d{2}/.test(html)) {
    fail(`Workday HH:MM timestamp in <time datetime> of ${rel}`)
  }
  if (/fonts\.googleapis\.com/.test(html)) {
    fail(`External Google Fonts reference left in ${rel}`)
  }
}

// Check bundled CSS for external Google Fonts / Noto Serif SC
const astroDir = path.join(distDir, '_astro')
if (fs.existsSync(astroDir)) {
  for (const f of fs.readdirSync(astroDir).filter(n => n.endsWith('.css'))) {
    const css = fs.readFileSync(path.join(astroDir, f), 'utf8')
    if (/fonts\.googleapis\.com|Noto Serif SC/i.test(css)) {
      fail(`External Google Fonts or Noto Serif SC left in _astro/${f}`)
    }
  }
}

// Home page
const homeHtml = read('index.html')
if (homeHtml) {
  const g = extractJsonLd(homeHtml, 'index.html')
  if (!g.some(n => n['@type'] === 'Person' && n['@id'] === `${siteOrigin}#person`)) fail('index.html missing Person #person')
  if (!g.some(n => n['@type'] === 'WebSite' && n['@id'] === `${siteOrigin}#website`)) fail('index.html missing WebSite #website')
  if (!homeHtml.includes('google-site-verification')) fail('index.html missing google-site-verification meta')
  if (!homeHtml.includes('href="/llms.txt"')) fail('index.html missing llms.txt alternate link')
}

// /work/taskflow/
const tfHtml = read('work/taskflow/index.html')
if (tfHtml) {
  const g = extractJsonLd(tfHtml, 'work/taskflow/index.html')
  if (!g.some(n => n['@type'] === 'SoftwareSourceCode' && n.name === 'taskflow')) {
    fail('work/taskflow/index.html missing SoftwareSourceCode for taskflow')
  }
  if (!g.some(n => n['@type'] === 'BreadcrumbList')) {
    fail('work/taskflow/index.html missing BreadcrumbList')
  }
}

// noindex pages: /search/, /daily/, /daily/*
for (const rel of ['search/index.html', 'daily/index.html']) {
  const html = read(rel)
  if (html && !html.includes('content="noindex, follow"')) fail(`${rel} missing noindex, follow`)
}
if (fs.existsSync(dailyOutDir)) {
  for (const ent of fs.readdirSync(dailyOutDir, { withFileTypes: true })) {
    if (!ent.isDirectory()) continue
    const rel = `daily/${ent.name}/index.html`
    const html = read(rel)
    if (!html) continue
    if (!html.includes('content="noindex, follow"')) fail(`${rel} missing noindex, follow`)
    const g = extractJsonLd(html, rel)
    if (g.some(n => n['@type'] === 'BlogPosting')) fail(`${rel} must not emit BlogPosting JSON-LD`)
    if (html.includes('article:published_time')) fail(`${rel} must not emit article:published_time`)
  }
}

// Published writing posts
for (const p of published) {
  const rel = `writing/${p.slug}/index.html`
  const html = read(rel)
  if (!html) continue
  const g = extractJsonLd(html, rel)
  const bp = g.find(n => n['@type'] === 'BlogPosting')
  if (!bp) fail(`${rel} missing BlogPosting JSON-LD`)
  else if (!/^\d{4}-\d{2}-\d{2}$/.test(String(bp.datePublished || ''))) {
    fail(`${rel} BlogPosting.datePublished is not pure YYYY-MM-DD: ${bp.datePublished}`)
  }
  const apt = html.match(/property="article:published_time" content="([^"]+)"/)?.[1] || ''
  if (!/^\d{4}-\d{2}-\d{2}$/.test(apt)) {
    fail(`${rel} article:published_time invalid: "${apt}"`)
  }
  if (!html.includes(`href="/writing/${p.slug}.md"`)) {
    fail(`${rel} missing markdown alternate link`)
  }
  const title = html.match(/<title>([^<]+)<\/title>/)?.[1]?.replace(/\s*·\s*Heggria$/, '') || ''
  const desc = html.match(/<meta name="description" content="([^"]+)"/)?.[1] || ''
  if (!desc || desc === title) {
    fail(`${rel} meta description empty or equals title ("${desc}")`)
  }
  if (p.slug !== 'recompute-case-study' && /FlowLab\.[A-Za-z0-9_-]+\.css/.test(html)) {
    fail(`${rel} unnecessarily loads FlowLab CSS`)
  }
}

// Flagship SVG dimensions (both light and dark variants)
for (const [slug, diagram] of [
  ['cross-vendor-blind-code-review', 'cross-vendor-blind-review'],
  ['retiring-agent-memory-daemon', 'memory-daemon-vs-git-files'],
  ['why-regex-lint-wasnt-enough', 'three-layer-publish-gate'],
]) {
  const html = read(`writing/${slug}/index.html`)
  if (!html) continue
  for (const suffix of ['', '-dark']) {
    const src = `/images/diagrams/${diagram}${suffix}.svg`
    const img = html.match(new RegExp(`<img[^>]*src="${src.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"[^>]*>`))?.[0] || ''
    if (!img || !/\bwidth="\d+"/.test(img) || !/\bheight="\d+"/.test(img)) {
      fail(`writing/${slug}/index.html SVG <img> missing width/height for ${src}: ${img}`)
    }
  }
}

// Archived draft stubs
for (const d of drafts) {
  const rel = `writing/${d.slug}/index.html`
  const html = read(rel)
  if (!html) continue
  if (!html.includes('content="noindex, follow"')) fail(`Archived stub ${rel} missing noindex, follow`)
  if (/<link rel="canonical"/.test(html)) fail(`Archived stub ${rel} must not emit conflicting rel="canonical"`)
  if (/FlowLab\.[A-Za-z0-9_-]+\.css/.test(html)) fail(`Archived stub ${rel} unnecessarily loads FlowLab CSS`)
}

if (errors.length > 0) {
  console.error(`SEO/GEO check FAILED (${errors.length} issue${errors.length === 1 ? '' : 's'}):`)
  for (const err of errors) console.error(`  - ${err}`)
  process.exit(1)
}

console.log(
  `SEO/GEO check PASS: ${published.length} published posts, ${drafts.length} archived stubs, ` +
  `sitemap=${6 + published.length} URLs, llms-full=${Buffer.byteLength(llmsFull || '', 'utf8')}B, 0 red-line/timestamp issues.`
)
