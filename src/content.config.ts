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

/**
 * 动态：短句、碎片，没有标题也不进列表页。
 * 正文就是 markdown 本身，所以没有 title / description；
 * 图片走 images 数组，一张就是大图、多张拼网格。
 */
const dynamic = defineCollection({
  loader: glob({ base: './src/content/dynamic', pattern: '**/*.md' }),
  schema: z.object({
    published: z.coerce.date(),
    /** 发布地点，显示在时间后面；留空不显示 */
    location: z.string().optional(),
    images: z.array(z.string()).default([]),
    /** 点赞基数：没有后端时就是一条写死的初始值 */
    likes: z.number().int().nonnegative().default(0),
    /** 评论基数；没有评论服务时留 0 */
    comments: z.number().int().nonnegative().default(0),
    pinned: z.boolean().default(false),
  }),
});

export const collections = { posts, dynamic };
