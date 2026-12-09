import { getSortedPosts } from '@/lib/posts';

/**
 * 分类 / 标签的统计结果。图表和胶囊都吃这一份数据，不用各自算一遍。
 *
 * 只统计「当前环境可见」的文章 —— getSortedPosts 在构建期已经滤掉草稿，
 * 开发环境则把草稿算进去，所以这里的数字跟侧栏资料卡永远一致。
 */
export interface Term {
  name: string;
  count: number;
}

/** 多的在前；同样多就按名字排，顺序不能每次构建都不一样 */
const byCountThenName = (a: Term, b: Term) =>
  b.count - a.count || a.name.localeCompare(b.name, 'zh-Hans-CN');

function tally(names: string[]): Term[] {
  const counts = new Map<string, number>();

  for (const raw of names) {
    const name = raw.trim();
    if (!name) continue;
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }

  return [...counts].map(([name, count]) => ({ name, count })).sort(byCountThenName);
}

export async function getCategories(): Promise<Term[]> {
  const posts = await getSortedPosts();
  return tally(posts.map((post) => post.data.category ?? ''));
}

export async function getTags(): Promise<Term[]> {
  const posts = await getSortedPosts();
  return tally(posts.flatMap((post) => post.data.tags));
}
