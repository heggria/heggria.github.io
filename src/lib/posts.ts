import type { CollectionEntry } from 'astro:content'

type Post = CollectionEntry<'posts'>
export function readingMinutes(body = '') {
  const clean = body.replace(/```[\s\S]*?```/g, '').replace(/<[^>]+>/g, '').replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
  const chinese = (clean.match(/[\u3400-\u9fff]/g) || []).length
  const words = (clean.match(/[a-zA-Z]+(?:['-][a-zA-Z]+)*/g) || []).length
  return Math.max(1, Math.ceil(chinese / 450 + words / 220))
}
export function formatDate(date: Date, compact = false) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Shanghai',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date).map((p) => [p.type, p.value]),
  )
  return compact ? `${parts.month}-${parts.day}` : `${parts.year}-${parts.month}-${parts.day}`
}
export function detectLang(lang: string | undefined, title: string): 'en' | 'zh' {
  if (lang === 'en' || lang === 'zh') return lang
  return /[\u3400-\u9fff]/.test(title) ? 'zh' : 'en'
}
export const postLang = (post: Post): 'en' | 'zh' => detectLang(post.data.lang, post.data.title)
export const postDisplayTitle = (post: Post) => post.data.title_en || post.data.title
export const postDisplayDescription = (post: Post) => post.data.description_en || post.data.description || post.data.title
export const yearOf = (post: Post) => Number(new Intl.DateTimeFormat('en', { timeZone: 'Asia/Shanghai', year: 'numeric' }).format(post.data.date))
export const postLink = (post: Post) => post.data.redirect || `/writing/${post.id}/`
export const published = (post: Post) => !post.data.draft && post.data.date <= new Date()
export const archived = (post: Post) => Boolean(post.data.draft)
export const newestFirst = (a: Post, b: Post) => b.data.date.valueOf() - a.data.date.valueOf()

type Daily = CollectionEntry<'daily'>
export const dailyLang = (d: Daily): 'en' | 'zh' => detectLang(d.data.lang, d.data.title)
export const dailyPublished = (d: Daily) => !d.data.draft && d.data.date <= new Date()
export const dailyNewestFirst = (a: Daily, b: Daily) => b.data.date.valueOf() - a.data.date.valueOf()
