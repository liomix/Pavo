import type { ImageCandidate } from './types';
import { providers } from './providers';

const ATTEMPT_TIMEOUT = 3_500;
const MIN_WIDTH = 800;
const MIN_HEIGHT = 420;
const MIN_RATIO = 1.25;
const MAX_RATIO = 2.6;

/** 挑图启发式：够大、适合 2:1 卡片裁切、授权越宽松越好 */
const score = (candidate: ImageCandidate): number => {
  const ratio = candidate.width / candidate.height;
  let total = 0;

  if (candidate.width >= 1200) total += 2;
  if (ratio >= 1.4 && ratio <= 2.0) total += 2;
  if (['cc0', 'pdm', 'by'].includes(candidate.license.toLowerCase())) total += 1;

  return total;
};

const usable = (candidate: ImageCandidate): boolean => {
  const ratio = candidate.width / candidate.height;
  return (
    candidate.width >= MIN_WIDTH &&
    candidate.height >= MIN_HEIGHT &&
    ratio >= MIN_RATIO &&
    ratio <= MAX_RATIO
  );
};

/** 关键词至少有一个词元出现在标题里：只看标题，避免「typescript（打字稿）」这类标签误命中的老照片 */
const relevant = (candidate: ImageCandidate, terms: string[]): boolean => {
  if (terms.length === 0) return true;
  const title = candidate.title.toLowerCase();
  return terms.some((term) => title.includes(term));
};

/** 各图源按结果位次轮流交错，避免聚合退化成「只看第一个图源」 */
const interleave = (lists: ImageCandidate[][]): ImageCandidate[] => {
  const result: ImageCandidate[] = [];
  const longest = Math.max(0, ...lists.map((list) => list.length));

  for (let index = 0; index < longest; index++) {
    for (const list of lists) {
      const item = list[index];
      if (item) result.push(item);
    }
  }

  return result;
};

/** 对一个关键词并发问所有图源，合并、过滤、去重、按评分排序 */
async function aggregate(query: string): Promise<ImageCandidate[]> {
  const signal = AbortSignal.timeout(ATTEMPT_TIMEOUT);
  const settled = await Promise.allSettled(
    providers.map((provider) => provider.search(query, signal)),
  );

  const lists: ImageCandidate[][] = providers.map(() => []);
  settled.forEach((result, index) => {
    if (result.status === 'fulfilled') lists[index]!.push(...result.value);
  });

  const seen = new Set<string>();
  const terms = query
    .toLowerCase()
    .split(/[\s,]+/)
    .filter((term) => term.length >= 2);

  return interleave(lists)
    .filter((candidate) => candidate.url.startsWith('http') && usable(candidate))
    .filter((candidate) => relevant(candidate, terms))
    .filter((candidate) => {
      if (seen.has(candidate.url)) return false;
      seen.add(candidate.url);
      return true;
    })
    .sort((a, b) => score(b) - score(a));
}

/**
 * 图片聚合搜索：按关键词优先级逐个尝试（每次只并发打一轮图源，避免被限流），
 * 命中即返回按评分排序的候选列表；全都搜不到返回空数组。
 */
export async function searchImages(queries: string[]): Promise<ImageCandidate[]> {
  for (const query of queries) {
    const candidates = await aggregate(query);
    if (candidates.length > 0) return candidates;
  }

  return [];
}
