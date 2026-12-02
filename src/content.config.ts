import { defineCollection } from 'astro:content'
import { glob } from 'astro/loaders'
import { z } from 'astro/zod'

const posts = defineCollection({
  loader: glob({ pattern: '**/*.{md,mdx}', base: './src/content/posts' }),
  schema: z.looseObject({
    title: z.string(),
    title_en: z.string().optional(),
    date: z.coerce.date(),
    description: z.string().optional(),
    description_en: z.string().optional(),
    duration: z.string().optional(),
    lang: z.string().optional(),
    tags: z.array(z.string()).default([]),
    draft: z.boolean().default(false),
    image: z.string().optional(),
    redirect: z.string().optional(),
    type: z.string().optional(),
  }),
})

const daily = defineCollection({
  loader: glob({ pattern: '*.md', base: './src/content/daily' }),
  schema: z.object({
    title: z.string(),
    title_en: z.string().optional(),
    date: z.coerce.date(),
    description: z.string(),
    description_en: z.string().optional(),
    lang: z.string().optional(),
    draft: z.boolean().default(false),
  }),
})

export const collections = { posts, daily }
