import rss from '@astrojs/rss'
import { getCollection } from 'astro:content'
import { published, newestFirst } from '../lib/posts'

export async function GET(context: { site: URL }) {
  const posts = (await getCollection('posts')).filter(published).sort(newestFirst)
  return rss({
    title: 'Heggria 的文章',
    description: '和 AI 搭档们一起写代码，以及一路上想明白的事。',
    site: context.site,
    customData: '<language>zh-CN</language>',
    items: posts.map(post => ({
      title: post.data.title,
      description: post.data.description || post.data.title,
      pubDate: post.data.date,
      link: `/writing/${post.id}/`,
    })),
  })
}
