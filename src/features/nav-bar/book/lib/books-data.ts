import { booksConfig } from '@/config/books';
import { fetchWxReadBooks } from './books-api';
import { readSnapshot, writeSnapshot } from './books-snapshot';
import type { BooksData } from './types';

/**
 * 图书数据链路（唯一出口）：
 *   本地快照 books.json 存在 → 直接读它；
 *   不存在 → 只有构建期才向微信读书抓一次并落盘；dev 永远不抓。
 *
 * 快照放在 src/content/books/books.json（src/content 已被 gitignore）。
 * 想手动更新数据 → `pnpm update:book`（不用删文件重跑构建）。
 */
const EMPTY: BooksData = { books: [], stats: null, calendar: null };
let warnedInDev = false;

export async function loadBooksData(): Promise<BooksData> {
  const saved = await readSnapshot();
  if (saved) return saved;

  /* 抓取只发生在构建期：dev 刷新页面不碰微信读书接口，不消耗配额 */
  if (!import.meta.env.PROD) {
    if (!warnedInDev) {
      warnedInDev = true;
      console.warn(
        '[books] 本地还没有图书数据（src/content/books/books.json）；pnpm build 时会自动抓取一次',
      );
    }
    return EMPTY;
  }

  const fetched = await fetchWxReadBooks(booksConfig);
  // 抓取失败（没配 Key / 网络 / 限流）不落盘，下次构建还会再试
  if (!fetched) return EMPTY;

  await writeSnapshot(fetched);
  return fetched;
}
