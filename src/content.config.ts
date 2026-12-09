import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const posts = defineCollection({
  loader: glob({ base: './src/content/posts', pattern: '**/*.md' }),
  schema: z.object({
    title: z.string(),
    description: z.string().default(''),
    published: z.coerce.date(),
    updated: z.coerce.date().optional(),
    tags: z.array(z.string()).default([]),
    category: z.string().optional(),
    /** 系列：同一主题下的连载，按发布时间先后就是阅读顺序；不填就是单篇 */
    series: z.string().optional(),
    image: z.string().optional(),
    /** 阅读量：没有后端时留空，卡片显示占位符 */
    views: z.number().int().nonnegative().optional(),
    draft: z.boolean().default(false),
    pinned: z.boolean().default(false),
  }),
});

export const collections = { posts };
