import type { CollectionEntry } from 'astro:content'

type Post = CollectionEntry<'posts'>

export function readingMinutes(body = '') {
  const clean = body.replace(/```[\s\S]*?```/g, '').replace(/<[^>]+>/g, '').replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
  const chinese = (clean.match(/[\u3400-\u9fff]/g) || []).length
  const words = (clean.match(/[a-zA-Z]+(?:['-][a-zA-Z]+)*/g) || []).length
  return Math.max(1, Math.ceil(chinese / 450 + words / 220))
}

export function wordCountOf(body = '') {
  const clean = body.replace(/```[\s\S]*?```/g, '').replace(/<[^>]+>/g, '').replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
  const chinese = (clean.match(/[\u3400-\u9fff]/g) || []).length
  const words = (clean.match(/[a-zA-Z0-9]+(?:['-][a-zA-Z0-9]+)*/g) || []).length
  return chinese + words
}

export type ContentLang = 'en' | 'zh'

// Dates follow the content's language: Chinese content uses Shanghai time, English content uses US Pacific time.
export const timeZoneFor = (lang: ContentLang) => (lang === 'zh' ? 'Asia/Shanghai' : 'America/Los_Angeles')

export function formatDate(date: Date, compact = false, lang: ContentLang = 'zh') {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: timeZoneFor(lang),
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date).map((p) => [p.type, p.value]),
  )
  return compact ? `${parts.month}-${parts.day}` : `${parts.year}-${parts.month}-${parts.day}`
}

export function dateOnly(date: Date, lang: ContentLang = 'zh'): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: timeZoneFor(lang) }).format(date)
}

export function utcMidnightDate(date: Date, lang: ContentLang = 'zh'): Date {
  return new Date(`${dateOnly(date, lang)}T00:00:00Z`)
}

export function detectLang(lang: string | undefined, title: string): 'en' | 'zh' {
  if (lang === 'en' || lang === 'zh') return lang
  return /[\u3400-\u9fff]/.test(title) ? 'zh' : 'en'
}

export function excerptOf(body = '', maxLen = 150): string {
  const stripped = body
    .replace(/```[\s\S]*?```/g, '\n')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/<[^>]+>/g, '')
    .replace(/^#{1,6}\s+.*$/gm, '')
    .replace(/^>\s?/gm, '')
    .replace(/^[-*+]\s+/gm, '')
    .replace(/^\d+\.\s+/gm, '')
    .replace(/[*_`~]/g, '')

  const paragraphs = stripped
    .split(/\n{2,}/)
    .map(p => p.replace(/\s+/g, ' ').trim())
    .filter(p => p.length >= 16)

  const text = paragraphs.join(' ').trim()
  if (!text) return ''
  if (text.length <= maxLen) return text

  const slice = text.slice(0, maxLen)
  const hasCjk = /[\u3400-\u9fff]/.test(slice)
  if (hasCjk) {
    const cut = Math.max(slice.lastIndexOf('。'), slice.lastIndexOf('；'), slice.lastIndexOf('，'))
    return (cut >= maxLen * 0.55 ? slice.slice(0, cut + 1) : `${slice.trimEnd()}…`).trim()
  }
  const space = slice.lastIndexOf(' ')
  return `${(space >= maxLen * 0.6 ? slice.slice(0, space) : slice).replace(/[,;:\s]+$/, '')}…`
}

export const postLang = (post: Post): 'en' | 'zh' => detectLang(post.data.lang, post.data.title)
export const postDisplayTitle = (post: Post) => post.data.title_en || post.data.title
export const postDisplayDescription = (post: Post) =>
  post.data.description_en || post.data.description || excerptOf(post.body) || post.data.title
export const yearOf = (post: Post) => Number(new Intl.DateTimeFormat('en', { timeZone: timeZoneFor(postLang(post)), year: 'numeric' }).format(post.data.date))
export const postLink = (post: Post) => post.data.redirect || `/writing/${post.id}/`
export const published = (post: Post) => !post.data.draft && dateOnly(post.data.date, postLang(post)) <= dateOnly(new Date(), postLang(post))
export const archived = (post: Post) => Boolean(post.data.draft)
export const newestFirst = (a: Post, b: Post) => b.data.date.valueOf() - a.data.date.valueOf()
export const rssOrder = (a: Post, b: Post) => {
  const byDay = dateOnly(b.data.date, postLang(b)).localeCompare(dateOnly(a.data.date, postLang(a)))
  if (byDay !== 0) return byDay
  const aEn = postLang(a) === 'en' ? 0 : 1
  const bEn = postLang(b) === 'en' ? 0 : 1
  if (aEn !== bEn) return aEn - bEn
  const byTime = b.data.date.valueOf() - a.data.date.valueOf()
  if (byTime !== 0) return byTime
  return a.id.localeCompare(b.id)
}
export function relatedPosts(current: Post, all: Post[], limit = 2): Post[] {
  const lang = postLang(current)
  const candidates = all.filter(p => published(p) && p.id !== current.id)
  return candidates
    .sort((a, b) => {
      const aSameLang = postLang(a) === lang ? 0 : 1
      const bSameLang = postLang(b) === lang ? 0 : 1
      if (aSameLang !== bSameLang) return aSameLang - bSameLang
      const aRecent = yearOf(a) >= 2026 ? 0 : 1
      const bRecent = yearOf(b) >= 2026 ? 0 : 1
      if (aRecent !== bRecent) return aRecent - bRecent
      return rssOrder(a, b)
    })
    .slice(0, limit)
}

type Daily = CollectionEntry<'daily'>
export const dailyLang = (d: Daily): 'en' | 'zh' => detectLang(d.data.lang, d.data.title)
export const dailyPublished = (d: Daily) => !d.data.draft && dateOnly(d.data.date, dailyLang(d)) <= dateOnly(new Date(), dailyLang(d))
export const dailyNewestFirst = (a: Daily, b: Daily) => b.data.date.valueOf() - a.data.date.valueOf()
