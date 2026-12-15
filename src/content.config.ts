import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import type { CoverConfig } from '@/config/cover';

/**
 * 封面输入的三态写法：
 *   cover: none                  不使用封面
 *   cover: /images/a.jpg         自定义封面（路径或任意 URL）
 *   cover: auto                  外链图（运行时聚合搜索，可用对象指定检索词）
 *   cover: { mode: remote, query: "Go 并发" }
 */
const coverInput = z.union([
  z.literal('none'),
  z.literal('auto'),
  z.string().min(1),
  z.union([
    z.object({ mode: z.literal('none') }),
    z.object({ mode: z.literal('remote'), query: z.string().optional() }),
    z.object({ mode: z.literal('custom'), src: z.string().min(1) }),
  ]),
]);

/** 同时兼容旧字段 image / remoteImage；新文章统一写 cover */
function normalizeCover(value: unknown, legacyImage?: string, legacyRemote?: boolean): CoverConfig {
  if (value === undefined) {
    if (legacyImage) return { mode: 'custom', src: legacyImage };
    if (legacyRemote === false) return { mode: 'none' };
    return { mode: 'remote' };
  }

  if (value === 'none') return { mode: 'none' };
  if (value === 'auto') return { mode: 'remote' };
  if (typeof value === 'string') return { mode: 'custom', src: value };

  const config = value as { mode: 'none' | 'remote' | 'custom'; src?: string; query?: string };
  if (config.mode === 'custom') return { mode: 'custom', src: config.src ?? '' };
  if (config.mode === 'none') return { mode: 'none' };
  return { mode: 'remote', query: config.query };
}

const posts = defineCollection({
  loader: glob({ base: './src/content/posts', pattern: '**/*.md' }),
  schema: z
    .object({
      title: z.string(),
      description: z.string().default(''),
      published: z.coerce.date(),
      updated: z.coerce.date().optional(),
      tags: z.array(z.string()).default([]),
      category: z.string().optional(),
      /** 系列：同一主题下的连载，按发布时间先后就是阅读顺序；不填就是单篇 */
      series: z.string().optional(),
      /** 封面三态：none / 自定义路径或 URL / auto（外链图）；不写等同 auto */
      cover: coverInput.optional(),
      /** 旧字段，等价于 cover；保留兼容，新文章写 cover */
      image: z.string().optional(),
      /** 旧字段，等价于 cover: none；保留兼容 */
      remoteImage: z.boolean().optional(),
      draft: z.boolean().default(false),
      pinned: z.boolean().default(false),
    })
    .transform(({ image, remoteImage, cover, ...rest }) => ({
      ...rest,
      cover: normalizeCover(cover, image, remoteImage),
    })),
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
    images: z.array(z.string()).default([]),
    pinned: z.boolean().default(false),
  }),
});

export const collections = { posts, dynamic };
