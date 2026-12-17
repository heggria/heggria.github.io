export const SITE_NAME = 'Heggria'
export const AUTHOR_NAME = 'Heggria'
export const AUTHOR_JOB_TITLE = 'Core Developer'
export const AUTHOR_ORG = {
  name: 'OpenDesign',
  url: 'https://github.com/nexu-io/open-design',
} as const
export const AUTHOR_LOCATION = 'Silicon Valley, CA, USA'
export const AUTHOR_KNOWS_ABOUT = [
  'AI coding agents',
  'Developer tools',
  'Declarative workflows',
  'TypeScript',
  'Go',
  'Python',
] as const
export const SAME_AS = [
  'https://github.com/heggria',
  'https://x.com/heggriabu',
  'https://www.npmjs.com/~heggria',
  'https://space.bilibili.com/20296120',
] as const
export const TWITTER_HANDLE = '@heggriabu'
export const GSC_VERIFICATION = 'iBm6KBJfiBJLOmW6jAtJCJlCbTiP7W9PhrDW6afMltw'
export const INDEXNOW_KEY = '5b69f44d84d92c3dcda7b4d9a1acc50e'

export function rssFeed(path: string) {
  return path.startsWith('/daily/')
    ? { title: 'Heggria · AI Daily', href: '/daily/rss.xml' }
    : { title: 'Heggria · Writing', href: '/rss.xml' }
}

export function siteOrigin(site?: URL): string {
  return new URL('/', site ?? 'https://heggria.github.io').href
}
