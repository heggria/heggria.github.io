import fs from 'node:fs'
import path from 'node:path'
import { defineConfig } from 'astro/config'
import { unified } from '@astrojs/markdown-remark'
import sitemap from '@astrojs/sitemap'
import remarkGfm from 'remark-gfm'

function collectDraftSlugs() {
  const dir = path.resolve('src/content/posts')
  const hidden = new Set()
  for (const name of fs.readdirSync(dir)) {
    if (!/\.mdx?$/.test(name)) continue
    const text = fs.readFileSync(path.join(dir, name), 'utf8')
    const fm = text.match(/^---\n([\s\S]*?)\n---/)
    if (fm && /^draft:\s*true\s*$/m.test(fm[1])) {
      const base = name.replace(/\.mdx?$/, '')
      hidden.add(base)
      hidden.add(base.toLowerCase().replace(/[^a-z0-9_-]+/g, ''))
    }
  }
  return hidden
}

const draftSlugs = collectDraftSlugs()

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
        const m = pathname.match(/^\/writing\/([^/]+)\/$/)
        if (m && draftSlugs.has(m[1])) return false
        return true
      },
    }),
  ],
  markdown: {
    processor: unified({ remarkPlugins: [remarkGfm] }),
    shikiConfig: {
      themes: {
        light: 'github-light',
        dark: 'github-dark',
      },
      wrap: true,
    },
  },
})
