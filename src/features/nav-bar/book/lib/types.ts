/** 图书页的数据契约：抓取层写、页面 / 书架 / 详情弹窗读，只保留 UI 真正用到的字段。 */

export type BookStatus = 'reading' | 'finished';

export interface BookRecord {
  id: string;
  title: string;
  author: string;
  /** 封面地址（微信读书图床，https） */
  cover: string;
  /** 微信读书阅读页地址 */
  link: string;
  /** 阅读状态：在读 / 读完 */
  status: BookStatus;
  /** 简介，可能为空 */
  intro: string;
  /** 全书字数：章节目录各章 wordCount 之和，0 表示没取到 */
  wordCount: number;
  /** 微信读书推荐值 0~1000（912 = 9.12 分），0 表示暂无评分 */
  rating: number;
  /** 参与评分人数，0 表示没取到 */
  ratingCount: number;
}

/** 阅读概览：顶部时长卡的六项统计（时长单位秒，天 / 本 / 条为计数） */
export interface ReadingStats {
  monthReadTime: number;
  /** 官方口径：本月总时长 / 本月已过天数 */
  monthDailyAverage: number;
  totalReadTime: number;
  /** 累计阅读天数 */
  totalReadDays: number;
  /** 读完本数 */
  totalFinished: number;
  /** 笔记条数 */
  totalNotes: number;
}

export interface ReadingCalendar {
  /** 有阅读记录的年份，倒序（最新在前） */
  years: number[];
  /** "YYYY-MM-DD" → 当天阅读秒数，只保留有记录的天 */
  days: Record<string, number>;
}

export interface BooksData {
  books: BookRecord[];
  stats: ReadingStats | null;
  calendar: ReadingCalendar | null;
}

/** 书架与详情弹窗用的展示态：数字和文案在构建期格式化好，客户端不再拼文案 */
export interface ShelfBook {
  id: string;
  title: string;
  author: string;
  cover: string;
  link: string;
  status: BookStatus;
  intro: string;
  /** 如「22.4 万字」，空串表示未知 */
  wordsText: string;
  /** 如「9.1 分」，空串表示暂无评分 */
  scoreText: string;
  /** 如「2376人评分」，空串表示没取到 */
  ratingLabel: string;
}
