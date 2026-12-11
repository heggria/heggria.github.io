#!/usr/bin/env node
// Generate share cards (1200x630 JPEG) for writing posts: public/og/writing/<slug>.jpg
//
//   pnpm og                 generate only cards that are missing (published posts)
//   pnpm og --all           regenerate every published post's card
//   pnpm og --slug a,b      limit to these posts (still only missing ones unless --all)
//   pnpm og --out <dir>     write somewhere other than public/og/writing
//   pnpm og --drafts        also consider draft posts
//   pnpm og --keep-html     keep the intermediate HTML/PNG files in the temp dir (prints its path)
//
// Dates use the same per-language rule as the site (src/lib/posts.ts):
// Chinese posts -> Asia/Shanghai, English posts -> America/Los_Angeles.
//
// Needs a Chromium-based browser (google-chrome, chromium, Chrome, Edge) and an image
// encoder: sharp (installed with Astro) or Python 3 + Pillow.

import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const require = createRequire(path.join(root, 'package.json'))

const args = process.argv.slice(2)
const opts = { all: false, drafts: false, out: path.join(root, 'public/og/writing'), slugs: null, keep: false }
for (let i = 0; i < args.length; i++) {
  const a = args[i]
  if (a === '--all' || a === '--force') opts.all = true
  else if (a === '--drafts') opts.drafts = true
  else if (a === '--keep-html') opts.keep = true
  else if (a === '--out') opts.out = path.resolve(args[++i])
  else if (a.startsWith('--out=')) opts.out = path.resolve(a.slice(6))
  else if (a === '--slug') opts.slugs = (args[++i] || '').split(',').filter(Boolean)
  else if (a.startsWith('--slug=')) opts.slugs = a.slice(7).split(',').filter(Boolean)
  else if (a === '-h' || a === '--help') {
    console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1, 13).map((l) => l.replace(/^\/\/ ?/, '')).join('\n'))
    process.exit(0)
  } else {
    console.error(`Unknown option: ${a}`)
    process.exit(1)
  }
}

const { dateOnly, detectLang } = await import(pathToFileURL(path.join(root, 'src/lib/posts.ts')).href)
// Minimal reader for the flat scalar keys used by post frontmatter (title, description, date, lang, draft).
function parseFrontmatter(src) {
  const out = {}
  for (const line of src.split(/\r?\n/)) {
    const m = line.match(/^([A-Za-z_][\w-]*):\s*(.*)$/)
    if (!m) continue
    let v = m[2].trim()
    if (v.startsWith('"')) {
      try { v = JSON.parse(v) } catch { v = v.slice(1, -1) }
    } else if (v.startsWith("'")) {
      v = v.slice(1, v.endsWith("'") ? -1 : undefined).replace(/''/g, "'")
    } else {
      v = v.replace(/\s+#.*$/, '')
    }
    out[m[1]] = v
  }
  return out
}

// ---------- posts ----------
const postsDir = path.join(root, 'src/content/posts')
function readPosts() {
  return fs
    .readdirSync(postsDir)
    .filter((f) => /\.(md|mdx)$/.test(f))
    .map((f) => {
      const raw = fs.readFileSync(path.join(postsDir, f), 'utf8')
      const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/)
      const fm = m ? parseFrontmatter(m[1]) : {}
      const slug = f.replace(/\.(md|mdx)$/, '')
      const title = String(fm.title ?? slug)
      const lang = detectLang(fm.lang, title)
      // Same parsing as z.coerce.date() in the content schema.
      const date = new Date(fm.date)
      return {
        slug,
        title,
        description: fm.description ? String(fm.description) : '',
        lang,
        draft: String(fm.draft) === 'true',
        dateText: Number.isNaN(date.valueOf()) ? '' : dateOnly(date, lang),
      }
    })
}

// ---------- browser ----------
function findBrowser() {
  const env = [process.env.CHROME_PATH, process.env.CHROMIUM_PATH].filter(Boolean)
  const candidates = [
    ...env,
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/snap/bin/chromium',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  ]
  for (const c of candidates) if (fs.existsSync(c)) return c
  for (const name of ['google-chrome', 'chromium', 'chromium-browser', 'chrome']) {
    const r = spawnSync(process.platform === 'win32' ? 'where' : 'which', [name], { encoding: 'utf8' })
    if (r.status === 0 && r.stdout.trim()) return r.stdout.trim().split(/\r?\n/)[0]
  }
  return null
}

// ---------- fonts ----------
function fontFile(pkg, rel) {
  try {
    const dir = path.dirname(require.resolve(`${pkg}/package.json`))
    const p = path.join(dir, rel)
    return fs.existsSync(p) ? p : null
  } catch {
    return null
  }
}

// ---------- template ----------
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

function html(post, assets) {
  const bg = post.lang === 'zh' ? assets.bgZh : assets.bgEn
  const faces = []
  if (assets.fraunces) faces.push(`@font-face{font-family:'Fraunces Variable';src:url('${pathToFileURL(assets.fraunces).href}') format('woff2');font-weight:100 900}`)
  if (assets.dm400) faces.push(`@font-face{font-family:'DM Sans';src:url('${pathToFileURL(assets.dm400).href}') format('woff2');font-weight:400}`)
  if (assets.dm500) faces.push(`@font-face{font-family:'DM Sans';src:url('${pathToFileURL(assets.dm500).href}') format('woff2');font-weight:500}`)
  const en = post.lang === 'en'
  return `<!doctype html><html><head><meta charset="utf-8"><style>
${faces.join('\n')}
html,body{margin:0;width:1200px;height:630px;overflow:hidden}
.card{position:relative;width:1200px;height:630px;background:#f6f2e9 url('${pathToFileURL(bg).href}') no-repeat 0 0/1200px 630px}
.block{position:absolute;left:72px;bottom:${en ? 117 : 115}px;width:${en ? 790 : 800}px}
.title{font-family:'Fraunces Variable','Fraunces','Noto Serif CJK SC','Songti SC',serif;font-weight:${en ? 700 : 700};
  font-size:${en ? 52 : 58}px;line-height:${en ? 64 : 75}px;color:#221c15;
  letter-spacing:${en ? '-0.005em' : '0'};overflow-wrap:anywhere}
.desc{margin-top:${en ? 40 : 30}px;font-family:'DM Sans','Noto Sans CJK SC','PingFang SC',sans-serif;font-weight:400;
  font-size:25px;line-height:39px;color:#71685d;overflow-wrap:anywhere;
  display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;overflow:hidden}
.date{position:absolute;left:290px;top:542px;font-family:'DM Sans',sans-serif;font-weight:500;font-size:21px;color:#70685e;white-space:nowrap;transform:scaleX(0.86);transform-origin:left center}
</style></head><body><div class="card">
<div class="block"><div class="title">${esc(post.title)}</div>${post.description ? `<div class="desc">${esc(post.description)}</div>` : ''}</div>
<div class="date">${esc(post.dateText)}</div>
</div></body></html>`
}

// ---------- encoding ----------
async function loadSharp() {
  for (const base of [path.join(root, 'node_modules/.pnpm/node_modules'), path.join(root, 'node_modules/astro'), root]) {
    try {
      const mod = await import(pathToFileURL(require.resolve('sharp', { paths: [base] })).href)
      return mod.default
    } catch {}
  }
  return null
}

function pillowAvailable() {
  const r = spawnSync('python3', ['-c', 'import PIL'], { encoding: 'utf8' })
  return r.status === 0
}

const JPEG_QUALITY = 86

async function main() {
  const posts = readPosts()
  fs.mkdirSync(opts.out, { recursive: true })
  let todo = posts.filter((p) => opts.drafts || !p.draft)
  if (opts.slugs) {
    const missing = opts.slugs.filter((s) => !posts.some((p) => p.slug === s))
    if (missing.length) {
      console.error(`No such post: ${missing.join(', ')}`)
      process.exit(1)
    }
    todo = posts.filter((p) => opts.slugs.includes(p.slug))
    if (!opts.all) todo = todo.filter((p) => !fs.existsSync(path.join(opts.out, `${p.slug}.jpg`)))
  } else if (!opts.all) {
    todo = todo.filter((p) => !fs.existsSync(path.join(opts.out, `${p.slug}.jpg`)))
  }
  if (!todo.length) {
    console.log('Share cards: nothing to generate (all present). Use --all to regenerate.')
    return
  }

  const browser = findBrowser()
  if (!browser) {
    console.error('No Chromium-based browser found. Install Chrome/Chromium or set CHROME_PATH.')
    process.exit(1)
  }
  const sharp = await loadSharp()
  const pillow = sharp ? false : pillowAvailable()
  if (!sharp && !pillow) {
    console.error('No JPEG encoder found: need sharp (comes with Astro) or Python 3 with Pillow.')
    process.exit(1)
  }

  const assetsDir = path.join(root, 'scripts/og-assets')
  const assets = {
    bgZh: path.join(assetsDir, 'bg-zh.png'),
    bgEn: path.join(assetsDir, 'bg-en.png'),
    icc: path.join(assetsDir, 'icc-srgb.icc'),
    fraunces: fontFile('@fontsource-variable/fraunces', 'files/fraunces-latin-full-normal.woff2'),
    dm400: fontFile('@fontsource/dm-sans', 'files/dm-sans-latin-400-normal.woff2'),
    dm500: fontFile('@fontsource/dm-sans', 'files/dm-sans-latin-500-normal.woff2'),
  }
  if (!assets.fraunces || !assets.dm500) console.warn('Warning: DM Sans / Fraunces font files not found; falling back to system fonts.')

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'og-cards-'))
  for (const post of todo) {
    const htmlPath = path.join(tmp, `${post.slug}.html`)
    const pngPath = path.join(tmp, `${post.slug}.png`)
    fs.writeFileSync(htmlPath, html(post, assets))
    const r = spawnSync(
      browser,
      [
        '--headless=new',
        '--no-sandbox',
        '--disable-gpu',
        '--hide-scrollbars',
        '--force-device-scale-factor=1',
        '--allow-file-access-from-files',
        '--window-size=1200,630',
        `--screenshot=${pngPath}`,
        pathToFileURL(htmlPath).href,
      ],
      { encoding: 'utf8', timeout: 60000 },
    )
    if (!fs.existsSync(pngPath)) {
      console.error(`Chrome failed for ${post.slug}:\n${r.stderr || r.stdout}`)
      process.exit(1)
    }
    const outPath = path.join(opts.out, `${post.slug}.jpg`)
    if (sharp) {
      await sharp(pngPath)
        .flatten({ background: '#f6f2e9' })
        .withIccProfile(assets.icc)
        .jpeg({ quality: JPEG_QUALITY, chromaSubsampling: '4:2:0', mozjpeg: false })
        .toFile(outPath)
    } else {
      const py = `
import sys
from PIL import Image
im = Image.open(sys.argv[1]).convert('RGB')
im.save(sys.argv[2], 'JPEG', quality=${JPEG_QUALITY}, subsampling=2, icc_profile=open(sys.argv[3],'rb').read())
`
      const e = spawnSync('python3', ['-c', py, pngPath, outPath, assets.icc], { encoding: 'utf8' })
      if (e.status !== 0) {
        console.error(e.stderr)
        process.exit(1)
      }
    }
    console.log(`wrote ${path.relative(root, outPath)}  [${post.lang}] ${post.dateText}  ${post.title}`)
  }
  if (opts.keep) console.log(`temp files: ${tmp}`)
  else fs.rmSync(tmp, { recursive: true, force: true })
  console.log(`Share cards: generated ${todo.length}.`)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
