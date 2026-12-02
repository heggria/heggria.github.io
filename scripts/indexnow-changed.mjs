#!/usr/bin/env node
import { execSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const ORIGIN = 'https://heggria.github.io'
const BASE_STATIC_URLS = [
  `${ORIGIN}/`,
  `${ORIGIN}/writing/`,
  `${ORIGIN}/work/`,
  `${ORIGIN}/work/taskflow/`,
  `${ORIGIN}/lab/`,
  `${ORIGIN}/about/`,
]

function changedFiles() {
  try {
    const out = execSync('git diff --name-only HEAD~1 HEAD', { encoding: 'utf8' })
    return out.split(/\r?\n/).map(s => s.trim()).filter(Boolean)
  } catch {
    return []
  }
}

function isPublishedPost(filePath) {
  if (!fs.existsSync(filePath)) return false
  const text = fs.readFileSync(filePath, 'utf8')
  const fm = text.match(/^---\n([\s\S]*?)\n---/)?.[1] || ''
  return !/^draft:\s*true\s*$/m.test(fm)
}

const files = changedFiles()
const urls = new Set()

for (const file of files) {
  if (file.startsWith('src/content/daily/')) continue
  if (file.startsWith('src/pages/search.astro')) continue
  if (file.startsWith('src/content/posts/') && /\.mdx?$/.test(file)) {
    if (isPublishedPost(file)) {
      const slug = path.basename(file).replace(/\.mdx?$/, '').toLowerCase().replace(/[^a-z0-9_-]+/g, '')
      urls.add(`${ORIGIN}/writing/${slug}/`)
      urls.add(`${ORIGIN}/writing/`)
      urls.add(`${ORIGIN}/`)
    }
    continue
  }
  if (file === 'src/pages/index.astro' || file === 'src/data/fleet.json' || file === 'src/data/life.json') {
    urls.add(`${ORIGIN}/`)
  } else if (file === 'src/pages/about.astro') {
    urls.add(`${ORIGIN}/about/`)
  } else if (file === 'src/pages/work.astro' || file === 'src/data/repositories.json') {
    urls.add(`${ORIGIN}/work/`)
  } else if (file === 'src/pages/work/taskflow.astro') {
    urls.add(`${ORIGIN}/work/taskflow/`)
  } else if (file === 'src/pages/lab.astro' || file === 'src/components/FlowLab.astro') {
    urls.add(`${ORIGIN}/lab/`)
  } else if (file === 'src/pages/writing/index.astro' || file === 'src/pages/writing/recompute-case-study.astro') {
    urls.add(`${ORIGIN}/writing/`)
    if (file.endsWith('recompute-case-study.astro')) urls.add(`${ORIGIN}/writing/recompute-case-study/`)
  } else if (file.startsWith('src/layouts/') || file.startsWith('src/components/StructuredData.astro')) {
    for (const u of BASE_STATIC_URLS) urls.add(u)
  }
}

console.log(JSON.stringify([...urls].sort()))
