import { formatDate } from '@/lib/format/date';
import { getSortedPosts } from '@/lib/posts';
import { readingStats } from '@/lib/reading-time';

/**
 * 把带 series 的文章按系列归堆。
 *
 * 系列内部按**发布时间升序**排 —— 连载的阅读顺序就是写作顺序，不按置顶、不按倒序；
 * 系列之间按各自**最新一篇**倒序，还在写的排前面。
 */
export interface SeriesPost {
  id: string;
  title: string;
  /** 2026-12-05：系列跨年，行里必须带年份 */
  iso: string;
}

export interface Series {
  name: string;
  posts: SeriesPost[];
  /** 首尾年份；同一年就只写一个数字 */
  span: string;
  /** 总字数，上万折成 1.2w */
  words: string;
  /** 最新一篇的日期，卡片底部写「最近更新」 */
  latestIso: string;
  /** 最新一篇的时间戳，只用来排序 */
  latest: number;
}

const compactWords = (value: number) =>
  value >= 10_000 ? `${(value / 10_000).toFixed(1)}w` : `${value}`;

export async function getSeries(): Promise<Series[]> {
  const posts = await getSortedPosts();
  const groups = new Map<
    string,
    { posts: SeriesPost[]; words: number; latest: number; years: number[] }
  >();

  for (const post of posts) {
    const name = post.data.series?.trim();
    if (!name) continue;

    const date = post.data.published;
    const iso = formatDate(date);
    const group = groups.get(name) ?? { posts: [], words: 0, latest: 0, years: [] };

    group.posts.push({ id: post.id, title: post.data.title, iso });
    group.words += readingStats(post.body).words;
    group.latest = Math.max(group.latest, date.getTime());
    group.years.push(date.getFullYear());
    groups.set(name, group);
  }

  return [...groups]
    .map(([name, group]) => {
      const first = Math.min(...group.years);
      const last = Math.max(...group.years);

      const posts = group.posts.sort((a, b) => a.iso.localeCompare(b.iso));

      return {
        name,
        posts,
        span: first === last ? `${first}` : `${first}—${last}`,
        words: compactWords(group.words),
        latestIso: posts[posts.length - 1].iso,
        latest: group.latest,
      };
    })
    .sort((a, b) => b.latest - a.latest);
}
