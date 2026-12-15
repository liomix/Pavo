/**
 * 点赞 API 的 HTTP 适配器：唯一知道点赞后端长什么样的地方。
 *
 * 契约来源 `D:/Code/Pavo-Server/api/openapi.yaml`：
 *   GET    /api/v1/likes?targets=kind:id,kind:id     （批量读计数与「我赞过没有」）
 *   PUT    /api/v1/likes/{kind}/{target...}          （点赞，幂等）
 *   DELETE /api/v1/likes/{kind}/{target...}          （取消点赞，幂等）
 *
 * 访客标识走 X-Visitor-Id 请求头（不放 URL，避免进历史记录 / 日志）；
 * 错误体同样是 RFC 9457 problem+json，按钮只关心成败，失败时由调用方回滚乐观状态。
 */
import { apiBase } from '@/config/api';
import type { Subject } from '@/lib/subject';

export interface LikeTally {
  target: Subject;
  count: number;
  liked: boolean;
}

export class LikeError extends Error {
  constructor(
    readonly code: string,
    readonly status: number,
  ) {
    super(code || `HTTP ${status}`);
    this.name = 'LikeError';
  }
}

const failure = async (response: Response): Promise<LikeError> => {
  let code = '';
  try {
    const body = (await response.json()) as { code?: string };
    code = body.code ?? '';
  } catch {
    /* 网关可能返回 HTML 错误页，只按状态码归一 */
  }
  return new LikeError(code, response.status);
};

const headersFor = (visitorId?: string): Record<string, string> => {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (visitorId) headers['X-Visitor-Id'] = visitorId;
  return headers;
};

const request = async <T>(path: string, init?: RequestInit): Promise<T> => {
  const response = await fetch(`${apiBase}${path}`, init);
  if (!response.ok) throw await failure(response);
  return (await response.json()) as T;
};

/** `kind:id` → 路径里的 `kind/id/segments`；文章 slug 的斜杠保持为路径分段 */
const targetPath = (subject: Subject): string => {
  const colon = subject.indexOf(':');
  const kind = colon >= 0 ? subject.slice(0, colon) : subject;
  const id = colon >= 0 ? subject.slice(colon + 1) : '';
  const encodedId = id.split('/').map(encodeURIComponent).join('/');
  return `${encodeURIComponent(kind)}/${encodedId}`;
};

export const likeService = {
  /** 批量读计数；结果按 target（`kind:id`）索引。一批最多 100，超了按批切 */
  async tallies(subjects: Subject[], visitorId?: string): Promise<Record<string, LikeTally>> {
    if (subjects.length === 0) return {};

    const batches: Subject[][] = [];
    for (let index = 0; index < subjects.length; index += 100) {
      batches.push(subjects.slice(index, index + 100));
    }

    const pages = await Promise.all(
      batches.map((batch) => {
        const query = new URLSearchParams({ targets: batch.join(',') });
        return request<{ items: LikeTally[] }>(`/api/v1/likes?${query.toString()}`, {
          headers: headersFor(visitorId),
        });
      }),
    );

    return Object.fromEntries(
      pages.flatMap((page) => page.items.map((item) => [item.target, item])),
    );
  },

  async like(subject: Subject, visitorId: string): Promise<LikeTally> {
    return request<LikeTally>(`/api/v1/likes/${targetPath(subject)}`, {
      method: 'PUT',
      headers: headersFor(visitorId),
    });
  },

  async unlike(subject: Subject, visitorId: string): Promise<LikeTally> {
    return request<LikeTally>(`/api/v1/likes/${targetPath(subject)}`, {
      method: 'DELETE',
      headers: headersFor(visitorId),
    });
  },
};
