import rss from '@astrojs/rss'
import { getCollection } from 'astro:content'
import { dailyPublished, dailyNewestFirst, dailyLang, utcMidnightDate } from '../../lib/posts'

export async function GET(context: { site: URL }) {
  const issues = (await getCollection('daily')).filter(dailyPublished).sort(dailyNewestFirst)
  return rss({
    title: 'Heggria · AI Daily',
    description: 'A daily radar of notable AI engineering news with primary source links, drafted by AI and reviewed before publishing.',
    site: context.site,
    customData: '<language>en</language>',
    items: issues.map(d => {
      const lang = dailyLang(d)
      const title = d.data.title_en ? (lang === 'zh' ? `${d.data.title_en} (中文)` : d.data.title_en) : d.data.title
      return {
        title,
        description: d.data.description_en || d.data.description,
        pubDate: utcMidnightDate(d.data.date, lang),
        link: `/daily/${d.id}/`,
      }
    }),
  })
}
