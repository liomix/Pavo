/**
 * 站点统计 API 的 HTTP 适配器：唯一知道后端统计接口长什么样的地方。
 *
 * 契约来源 `D:/Code/Pavo-Server/api/openapi.yaml`：
 *   GET  /api/v1/stats/site                 站点累计访问量与访客数
 *   POST /api/v1/stats/site/visits          上报一次访问（带 visitorId 才计入访客数）
 *   GET  /api/v1/stats/posts?slugs=a,b      批量读取文章浏览量（≤100）
 *   POST /api/v1/stats/posts/views          文章浏览量 +1，返回该文最新值
 */
import { apiBase } from '@/config/api';

export interface SiteStats {
  views: number;
  visitors: number;
  updatedAt?: string;
}

export interface PostViews {
  slug: string;
  views: number;
}

export class StatsError extends Error {
  constructor(
    readonly code: string,
    readonly status: number,
  ) {
    super(code || `HTTP ${status}`);
    this.name = 'StatsError';
  }
}

const failure = async (response: Response): Promise<StatsError> => {
  let code = '';
  try {
    const body = (await response.json()) as { code?: string };
    code = body.code ?? '';
  } catch {
    /* 网关可能返回 HTML 错误页，只按状态码归一 */
  }
  return new StatsError(code, response.status);
};

const request = async <T>(path: string, init?: RequestInit): Promise<T> => {
  const response = await fetch(`${apiBase}${path}`, {
    ...init,
    headers: { Accept: 'application/json', ...init?.headers },
  });
  if (!response.ok) throw await failure(response);
  return (await response.json()) as T;
};

export const statsService = {
  getSiteStats(): Promise<SiteStats> {
    return request<SiteStats>('/api/v1/stats/site');
  },

  recordVisit(visitorId?: string): Promise<SiteStats> {
    return request<SiteStats>('/api/v1/stats/site/visits', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(visitorId ? { visitorId } : {}),
    });
  },

  /** 批量读文章浏览量；结果按 slug 索引。一批最多 100，超了按批切 */
  async getPostViews(slugs: string[]): Promise<Record<string, number>> {
    const unique = [...new Set(slugs.map((slug) => slug.trim()).filter(Boolean))];
    if (unique.length === 0) return {};

    const batches: string[][] = [];
    for (let index = 0; index < unique.length; index += 100) {
      batches.push(unique.slice(index, index + 100));
    }

    const pages = await Promise.all(
      batches.map((batch) => {
        const query = new URLSearchParams({ slugs: batch.join(',') });
        return request<{ items: PostViews[] }>(`/api/v1/stats/posts?${query.toString()}`);
      }),
    );

    return Object.fromEntries(
      pages.flatMap((page) => page.items.map((item) => [item.slug, item.views])),
    );
  },

  recordPostView(slug: string): Promise<PostViews> {
    return request<PostViews>('/api/v1/stats/posts/views', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ slug }),
    });
  },
};
