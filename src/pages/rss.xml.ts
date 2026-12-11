import rss from '@astrojs/rss'
import { getCollection } from 'astro:content'
import { published, rssOrder, utcMidnightDate, postLang, postDisplayDescription } from '../lib/posts'

export async function GET(context: { site: URL }) {
  const posts = (await getCollection('posts')).filter(published).sort(rssOrder)
  return rss({
    title: 'Heggria · Writing',
    description: 'Notes on writing production software with AI coding agents, developer tools, and engineering trade-offs.',
    site: context.site,
    customData: '<language>en</language>',
    items: posts.map(post => {
      const lang = postLang(post)
      const title = post.data.title_en
        ? (lang === 'zh' ? `${post.data.title_en} (中文)` : post.data.title_en)
        : post.data.title
      return {
        title,
        description: postDisplayDescription(post),
        pubDate: utcMidnightDate(post.data.date, lang),
        link: `/writing/${post.id}/`,
      }
    }),
  })
}
