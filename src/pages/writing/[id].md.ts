import type { APIContext, GetStaticPaths } from 'astro'
import { getCollection, type CollectionEntry } from 'astro:content'
import { dateOnly, postDisplayDescription, postLang, published } from '../../lib/posts'
import { AUTHOR_NAME, siteOrigin } from '../../lib/site'

export const getStaticPaths: GetStaticPaths = async () => {
  const posts = (await getCollection('posts')).filter(published)
  return posts.map(post => ({
    params: { id: post.id },
    props: { post },
  }))
}

export function GET(context: APIContext) {
  const { post } = context.props as { post: CollectionEntry<'posts'> }
  const origin = siteOrigin(context.site)
  const lang = postLang(post)
  const url = new URL(`/writing/${post.id}/`, origin).href
  const pubDate = dateOnly(post.data.date, lang)

  const header: string[] = [
    '---',
    `title: ${JSON.stringify(post.data.title)}`,
  ]
  if (post.data.title_en) {
    header.push(`title_en: ${JSON.stringify(post.data.title_en)}`)
  }
  header.push(
    `author: ${JSON.stringify(AUTHOR_NAME)}`,
    `date: ${pubDate}`,
    `lang: ${lang === 'zh' ? 'zh-CN' : 'en'}`,
    `url: ${url}`,
    `description: ${JSON.stringify(postDisplayDescription(post))}`,
  )
  if (post.data.tags.length > 0) {
    header.push(`tags: [${post.data.tags.map(t => JSON.stringify(t)).join(', ')}]`)
  }
  header.push('---', '')

  const body = `${header.join('\n')}${(post.body ?? '').trim()}\n`
  return new Response(body, {
    headers: { 'Content-Type': 'text/markdown; charset=utf-8' },
  })
}
