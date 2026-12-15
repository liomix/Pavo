import type { Post } from '@/lib/posts';

const ASCII = /^[\x20-\x7e]+$/;

/**
 * 从文章里取检索关键词：英文标签（图库索引更友好）优先，其次全部标签，最后标题。
 * 最多两轮查询，避免冷门词把首屏拖太久。
 */
export function imageQueries(post: Post): string[] {
  const { title, tags } = post.data;

  const allTags = tags.map((tag) => tag.trim()).filter(Boolean);
  const asciiTags = allTags.filter((tag) => ASCII.test(tag));

  const primary = asciiTags.length > 0 ? asciiTags.join(' ') : allTags.join(' ');
  const secondary = asciiTags.length > 0 ? title : allTags.join(' ') || title;

  return [...new Set([primary, secondary].map((query) => query.trim()).filter(Boolean))].slice(0, 2);
}
