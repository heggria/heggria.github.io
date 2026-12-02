import rss from '@astrojs/rss'
import { getCollection } from 'astro:content'
import { dailyPublished, dailyNewestFirst } from '../../lib/posts'

export async function GET(context: { site: URL }) {
  const issues = (await getCollection('daily')).filter(dailyPublished).sort(dailyNewestFirst)
  return rss({
    title: 'Heggria 的 AI 动向',
    description: '每天傍晚整理一次当天值得看的 AI 消息，我看过再发。',
    site: context.site,
    customData: '<language>zh-CN</language>',
    items: issues.map(d => ({ title: d.data.title, description: d.data.description, pubDate: d.data.date, link: `/daily/${d.id}/` })),
  })
}
