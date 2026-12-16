import type { BooksConfig } from '@/config/books';
import type {
  BookRecord,
  BooksData,
  BookStatus,
  ReadingCalendar,
  ReadingStats,
} from './types';

/**
 * 微信读书数据抓取（只在构建期、本地没有图书数据时被调用一次）。
 *
 * 走官方 Agent Gateway：
 *   POST https://i.weread.qq.com/api/agent/gateway
 *   Authorization: Bearer wrk-xxxxxxxx
 * 业务参数与 api_name / skill_version 平铺在 body 顶层，不要包一层 params。
 * 网关只放行 weread.qq.com 跨域，所以只能在构建（服务端）时抓，浏览器里不请求。
 */

const GATEWAY_URL = 'https://i.weread.qq.com/api/agent/gateway';

/** 微信读书按北京时间切天：时间戳整体挪 8 小时再取 UTC 日期，就是当天的日期键 */
const CALENDAR_TZ = 8 * 3600;

/** 补书籍详情时最多同时发几个请求，避免一次并行几十个把网关打挂 */
const DETAIL_CONCURRENCY = 4;

// ── 网关返回体里只关心这部分，其余字段忽略 ────────────────────────────────

interface ShelfResponse {
  books?: Array<{
    bookId?: string;
    title?: string;
    author?: string;
    cover?: string;
    deepLink?: string;
    readerLink?: string;
    finishReading?: number;
    readUpdateTime?: number;
  }>;
}

interface ReadDataResponse {
  dayAverageReadTime?: number;
  readDays?: number;
  totalReadTime?: number;
  /** 「读过 / 读完 / 阅读 / 笔记」小结：counts 形如 "3本" "258天" "58条" */
  readStat?: Array<{ stat?: string; counts?: string }>;
  errcode?: number;
  errmsg?: string;
}

/** 书籍详情：简介与推荐值 */
interface BookInfoResponse {
  intro?: string;
  newRating?: number;
  newRatingCount?: number;
}

/** 年度统计：dailyReadTimes 是「某天 00:00（北京时间）→ 当天阅读秒数」 */
interface AnnualResponse {
  dailyReadTimes?: Record<string, number>;
}

/** 章节目录：没有「全书字数」字段，只能把每章的 wordCount 累加 */
interface ChapterInfoResponse {
  chapters?: Array<{ wordCount?: number }>;
}

interface GatewayError {
  errcode?: number;
  errmsg?: string;
  upgrade_info?: unknown;
}

function readApiKey(): string {
  const fromProcess =
    typeof process === 'undefined' ? undefined : process.env.WXREAD_API_KEY;
  if (fromProcess?.trim()) return fromProcess.trim();

  const env = import.meta.env as Record<string, string | undefined> | undefined;
  return env?.WXREAD_API_KEY?.trim() ?? '';
}

/**
 * 真正打网关：网络 / 超时 / errcode 一律返回 null 交给调用方降级，
 * 保证接口不可用时构建不会失败。
 */
async function callGateway<T>(
  apiName: string,
  apiKey: string,
  config: BooksConfig,
  payload: Record<string, unknown> = {},
): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(
    () => controller.abort(),
    Math.max(1000, config.timeout),
  );

  try {
    const response = await fetch(GATEWAY_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        api_name: apiName,
        skill_version: config.skillVersion || '1.0.5',
        ...payload,
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      console.warn(`[books] ${apiName}: HTTP ${response.status}`);
      return null;
    }

    const data = (await response.json()) as T & GatewayError;
    if (data.errcode) {
      console.warn(`[books] ${apiName}: errcode ${data.errcode} ${data.errmsg ?? ''}`);
      return null;
    }
    if (data.upgrade_info) {
      console.warn(`[books] ${apiName}: 返回 upgrade_info，请调高 booksConfig.skillVersion`);
    }
    return data;
  } catch (error) {
    // 只打接口名和错误本身，绝不打印 apiKey
    console.warn(`[books] ${apiName}: 请求失败`, error);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

// ── 字段清洗：网关字符串会被写进页面 / 属性，统一压掉控制字符并限长 ──────────

function cleanText(value: unknown, max: number): string {
  if (typeof value !== 'string') return '';
  const text = Array.from(value)
    .map((char) => {
      const code = char.codePointAt(0) ?? 0;
      const isBlank = code < 0x20 || code === 0x7f || code === 0x2028 || code === 0x2029;
      return isBlank ? ' ' : char;
    })
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
  return text.length > max ? `${text.slice(0, max)}…` : text;
}

/** 只接受 https 绝对地址：挡住 javascript: / data: 这类伪协议进到 href / src */
function cleanUrl(value: unknown): string {
  if (typeof value !== 'string' || !value) return '';
  try {
    const url = new URL(value);
    return url.protocol === 'https:' ? url.toString() : '';
  } catch {
    return '';
  }
}

// ── 整理书架 / 补详情 / 热力图 ─────────────────────────────────────────────

function normalizeBooks(data: ShelfResponse | null): BookRecord[] {
  const books = data?.books ?? [];
  return books
    .filter((book) => book.title)
    .map((book) => {
      const id = cleanText(book.bookId, 32);
      return {
        id,
        title: cleanText(book.title, 120),
        author: cleanText(book.author, 80),
        cover: cleanUrl(book.cover),
        link:
          cleanUrl(book.deepLink) ||
          cleanUrl(book.readerLink) ||
          (id
            ? `https://weread.qq.com/book-detail?type=1&v=${encodeURIComponent(id)}`
            : ''),
        status: (book.finishReading === 1 ? 'finished' : 'reading') as BookStatus,
        intro: '',
        wordCount: 0,
        rating: 0,
        ratingCount: 0,
        // 只用于下面排序，落盘前删掉
        lastReadAt: book.readUpdateTime ?? 0,
      };
    })
    .sort((a, b) => b.lastReadAt - a.lastReadAt)
    .map(({ lastReadAt: _lastReadAt, ...record }) => record);
}

/** 给书补简介、字数、评分（详情弹窗用）；失败不影响书架本身 */
async function attachBookDetails(
  config: BooksConfig,
  apiKey: string,
  books: BookRecord[],
): Promise<void> {
  if (books.length === 0) return;

  let cursor = 0;
  const worker = async () => {
    while (cursor < books.length) {
      const book = books[cursor++];
      if (!book.id) continue;
      const [info, chapters] = await Promise.all([
        callGateway<BookInfoResponse>('/book/info', apiKey, config, { bookId: book.id }),
        callGateway<ChapterInfoResponse>('/book/chapterinfo', apiKey, config, {
          bookId: book.id,
        }),
      ]);

      book.intro = cleanText(info?.intro, 600);
      book.rating = info?.newRating ?? 0;
      book.ratingCount = info?.newRatingCount ?? 0;
      book.wordCount = (chapters?.chapters ?? []).reduce(
        (sum, chapter) => sum + (chapter.wordCount ?? 0),
        0,
      );
    }
  };

  await Promise.all(
    Array.from({ length: Math.min(DETAIL_CONCURRENCY, books.length) }, worker),
  );
}

function toDateKey(unixSeconds: number): string {
  return new Date((unixSeconds + CALENDAR_TZ) * 1000).toISOString().slice(0, 10);
}

/**
 * 阅读热力图：按年取 dailyReadTimes，合并成 "YYYY-MM-DD" → 秒数。
 * 年度接口用 baseTime 定位年份，边界几天会跨年，按年份前缀过滤掉。
 */
async function fetchCalendar(
  config: BooksConfig,
  apiKey: string,
): Promise<ReadingCalendar | null> {
  const span = Math.max(1, Math.min(10, config.heatmapYears));
  const nowYear = Number(toDateKey(Math.floor(Date.now() / 1000)).slice(0, 4));
  const years = Array.from({ length: span }, (_, index) => nowYear - index);

  const responses = await Promise.all(
    years.map((year) =>
      callGateway<AnnualResponse>('/readdata/detail', apiKey, config, {
        mode: 'annually',
        baseTime: Math.floor(Date.UTC(year, 0, 1) / 1000) + CALENDAR_TZ,
      }),
    ),
  );

  const days: Record<string, number> = {};
  const filled: number[] = [];

  responses.forEach((response, index) => {
    const daily = response?.dailyReadTimes;
    if (!daily) return;
    const year = years[index];
    const prefix = String(year);
    let hasData = false;
    for (const [stamp, seconds] of Object.entries(daily)) {
      if (!seconds || seconds <= 0) continue;
      const key = toDateKey(Number(stamp));
      if (!key.startsWith(prefix)) continue;
      days[key] = seconds;
      hasData = true;
    }
    if (hasData) filled.push(year);
  });

  return filled.length > 0 ? { years: filled, days } : null;
}

/** 取 readStat 里某条小结的计数（counts 可能带「本 / 天 / 条」后缀或千分位逗号） */
function statCount(entries: ReadDataResponse['readStat'], label: string): number {
  const raw = entries?.find((entry) => entry.stat === label)?.counts;
  const digits = raw?.replace(/,/g, '').match(/\d+/)?.[0];
  return digits ? Number(digits) : 0;
}

/**
 * 拉取一次完整图书数据：书架 + 阅读统计 + 热力图并行，任一失败不影响其它部分。
 * 书架没拿到返回 null（调用方据此决定不落盘、下次构建重试）。
 */
export async function fetchWxReadBooks(config: BooksConfig): Promise<BooksData | null> {
  const apiKey = readApiKey();
  if (!apiKey) {
    console.warn(
      '[books] 未配置 WXREAD_API_KEY，跳过抓取；书架将为空（配置环境变量后重新构建即可）',
    );
    return null;
  }

  const [shelf, monthly, overall, calendar] = await Promise.all([
    callGateway<ShelfResponse>('/shelf/sync', apiKey, config),
    config.showStats
      ? callGateway<ReadDataResponse>('/readdata/detail', apiKey, config, { mode: 'monthly' })
      : null,
    config.showStats
      ? callGateway<ReadDataResponse>('/readdata/detail', apiKey, config, { mode: 'overall' })
      : null,
    config.showHeatmap ? fetchCalendar(config, apiKey) : null,
  ]);

  if (!shelf) return null;

  const books = normalizeBooks(shelf);

  // 详情只补真正会展示的那几本（按 limit 截断后的）
  if (config.showDetail && books.length > 0) {
    const limit = Math.max(0, config.limit);
    await attachBookDetails(config, apiKey, limit > 0 ? books.slice(0, limit) : books);
  }

  let stats: ReadingStats | null = null;
  if (monthly || overall) {
    const fallbackAverage = monthly?.readDays
      ? Math.round((monthly.totalReadTime ?? 0) / monthly.readDays)
      : 0;
    stats = {
      monthReadTime: monthly?.totalReadTime ?? 0,
      monthDailyAverage: monthly?.dayAverageReadTime ?? fallbackAverage,
      totalReadTime: overall?.totalReadTime ?? 0,
      totalReadDays: overall?.readDays ?? statCount(overall?.readStat, '阅读'),
      totalFinished: statCount(overall?.readStat, '读完'),
      totalNotes: statCount(overall?.readStat, '笔记'),
    };
  }

  return { books, stats, calendar };
}
