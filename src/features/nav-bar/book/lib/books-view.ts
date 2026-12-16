import type { BookRecord, ShelfBook } from './types';

/**
 * 把抓取层的 BookRecord 整理成书架 / 详情弹窗用的展示态。
 * 字数 / 评分 / 评分人数在构建期格式化好，客户端不再拼文案。
 */

/** 字数上万折成「22.4 万字」；0 表示没取到 */
const formatWords = (count: number) =>
  count ? `${(count / 10000).toFixed(1)} 万字` : '';

/** 微信读书推荐值 0~1000 → 「9.1 分」；0 表示暂无评分 */
const formatScore = (rating: number) =>
  rating ? `${(rating / 100).toFixed(1)} 分` : '';

/** 评分人数上万折成「2.4万人评分」，其余原样 */
const formatRatingCount = (count: number) => {
  if (!count) return '';
  return count >= 10000
    ? `${(count / 10000).toFixed(1)}万人评分`
    : `${count}人评分`;
};

export function toShelfBooks(books: BookRecord[]): ShelfBook[] {
  return books.map((book) => ({
    id: book.id,
    title: book.title,
    author: book.author,
    cover: book.cover,
    link: book.link,
    status: book.status,
    intro: book.intro,
    wordsText: formatWords(book.wordCount),
    scoreText: formatScore(book.rating),
    ratingLabel: formatRatingCount(book.ratingCount),
  }));
}
