import type { APIRoute } from 'astro';
import { getSortedPosts } from '@/lib/posts';
import type { SearchEntry } from '@/lib/search';
import { postUrl } from '@/lib/seo/url';

/** 把 markdown 压成一行纯文本：代码块、图片、链接语法都不该进搜索 */
function plainText(markdown: string): string {
  return markdown
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/[#>*_`~]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * 搜索索引：构建期从文章集合生成，前端第一次打开搜索时取一次。
 * 正文截到 1600 字 —— 够命中，也不至于把索引撑大。
 */
export const GET: APIRoute = async () => {
  const posts = await getSortedPosts();

  const entries: SearchEntry[] = posts.map((post) => ({
    url: postUrl(post.id),
    title: post.data.title,
    description: post.data.description,
    category: post.data.category ?? '',
    tags: post.data.tags,
    date: post.data.published.toISOString().slice(0, 10),
    content: plainText(post.body ?? '').slice(0, 1600),
  }));

  return new Response(JSON.stringify(entries), {
    headers: { 'content-type': 'application/json; charset=utf-8' },
  });
};
