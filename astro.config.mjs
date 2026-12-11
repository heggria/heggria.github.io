import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'astro/config'
import { unified } from '@astrojs/markdown-remark'
import sitemap from '@astrojs/sitemap'
import remarkGfm from 'remark-gfm'
import rehypeSvgDimensions from './src/lib/rehype-svg-dimensions.mjs'

// Dates follow the content's language: Chinese content uses Shanghai time, English content uses US Pacific time.
// Same rule as detectLang in src/lib/posts.ts: frontmatter lang wins, otherwise a CJK title means Chinese.
function contentLang(fm) {
  const lang = fm.match(/^lang:\s*['"]?([A-Za-z-]+)/m)?.[1]?.toLowerCase()
  if (lang === 'en' || lang === 'zh' || lang?.startsWith('zh-') || lang?.startsWith('en-')) return lang.startsWith('zh') ? 'zh' : 'en'
  const title = fm.match(/^title:\s*(.+)$/m)?.[1] ?? ''
  return /[\u3400-\u9fff]/.test(title) ? 'zh' : 'en'
}

function toLocalDateOnly(raw, lang) {
  const d = new Date(raw.trim().replace(/^['"]|['"]$/g, ''))
  if (Number.isNaN(d.getTime())) return null
  return new Intl.DateTimeFormat('en-CA', { timeZone: lang === 'zh' ? 'Asia/Shanghai' : 'America/Los_Angeles' }).format(d)
}

function scanPosts() {
  const dir = path.resolve('src/content/posts')
  const hidden = new Set()
  const dates = new Map()
  let latest = ''
  for (const name of fs.readdirSync(dir)) {
    if (!/\.mdx?$/.test(name)) continue
    const text = fs.readFileSync(path.join(dir, name), 'utf8')
    const fm = text.match(/^---\n([\s\S]*?)\n---/)
    const base = name.replace(/\.mdx?$/, '')
    const normalized = base.toLowerCase().replace(/[^a-z0-9_-]+/g, '')
    if (fm && /^draft:\s*true\s*$/m.test(fm[1])) {
      hidden.add(base)
      hidden.add(normalized)
      continue
    }
    const dateMatch = fm?.[1].match(/^date:\s*(.+)$/m)
    const ymd = dateMatch ? toLocalDateOnly(dateMatch[1], contentLang(fm[1])) : null
    if (ymd) {
      dates.set(base, ymd)
      dates.set(normalized, ymd)
      if (!latest || ymd > latest) latest = ymd
    }
  }
  return { draftSlugs: hidden, postDates: dates, latestPostDate: latest || '2026-12-02' }
}

const { draftSlugs, postDates, latestPostDate } = scanPosts()

function normalizeSitemapLastmod() {
  return {
    name: 'normalize-sitemap-lastmod',
    hooks: {
      'astro:build:done': ({ dir }) => {
        const outDir = fileURLToPath(dir)
        for (const file of ['sitemap-0.xml', 'sitemap-index.xml']) {
          const full = path.join(outDir, file)
          if (!fs.existsSync(full)) continue
          const xml = fs.readFileSync(full, 'utf8')
          const clean = xml.replace(/<lastmod>(\d{4}-\d{2}-\d{2})T[^<]+<\/lastmod>/g, '<lastmod>$1</lastmod>')
          if (clean !== xml) fs.writeFileSync(full, clean, 'utf8')
        }
      },
    },
  }
}

export default defineConfig({
  site: 'https://heggria.github.io',
  output: 'static',
  trailingSlash: 'always',
  integrations: [
    sitemap({
      namespaces: { news: false, video: false },
      filter: (page) => {
        const pathname = new URL(page).pathname
        if (pathname.startsWith('/posts/')) return false
        if (pathname === '/search/' || pathname.startsWith('/search/')) return false
        if (pathname === '/daily/' || pathname.startsWith('/daily/')) return false
        const m = pathname.match(/^\/writing\/([^/]+)\/$/)
        if (m && draftSlugs.has(m[1])) return false
        return true
      },
      serialize: (item) => {
        const pathname = new URL(item.url).pathname
        const m = pathname.match(/^\/writing\/([^/]+)\/$/)
        const lastmod = (m && postDates.get(m[1])) || latestPostDate
        return { ...item, lastmod }
      },
    }),
    normalizeSitemapLastmod(),
  ],
  markdown: {
    processor: unified({
      remarkPlugins: [remarkGfm],
      rehypePlugins: [rehypeSvgDimensions],
    }),
    shikiConfig: {
      themes: {
        light: 'github-light',
        dark: 'github-dark',
      },
      wrap: true,
    },
  },
})
