/**
 * 评论 API 的 HTTP 适配器：唯一知道后端长什么样的地方。
 *
 * 契约来源 `D:/Code/Pavo-Server/api/openapi.yaml`（subject 模型）：
 *   GET    /api/v1/comments?subject=kind:id&cursor=&limit=
 *   POST   /api/v1/comments                （subject 在 body；Idempotency-Key 让重试安全）
 *   GET    /api/v1/comments/counts?targets=kind:id,kind:id
 *   GET    /api/v1/comments/{id}
 *   GET    /api/v1/comments/{id}/replies?cursor=&limit=
 *   DELETE /api/v1/comments/{id}           （Bearer deleteToken）
 *
 * 错误体是 RFC 9457 problem+json，客户端只认 `code` —— 状态码可能被反向代理改写，
 * `title` 是给日志看的英文，两者都不该出现在界面上。
 */
import { apiBase } from '@/config/api';
import type {
  Comment,
  CommentIdentity,
  CommentPage,
  CommentService,
  CommentDraft,
  CreatedComment,
  ListOptions,
  Subject,
} from './types';

/** 带机器可读 code 的失败；`fields` 用来把错误定位到具体输入框 */
export class CommentError extends Error {
  constructor(
    readonly code: string,
    readonly status: number,
    readonly fields: { field: string; code: string }[] = [],
  ) {
    super(code);
    this.name = 'CommentError';
  }
}

/** code → 中文文案。后端新增 code 时落到最后那条兜底，不会显示英文 */
const MESSAGES: Record<string, string> = {
  VALIDATION_FAILED: '有几项填写不合要求，检查一下再发',
  MALFORMED_REQUEST: '请求格式不对，刷新页面再试',
  PAYLOAD_TOO_LARGE: '内容太长了',
  UNAUTHENTICATED: '凭据失效了，刷新页面再试',
  RESOURCE_CONFLICT: '这条已经发过了',
  RESOURCE_NOT_FOUND: '这条评论不在了',
  RATE_LIMITED: '发得太快了，稍等一下',
  REQUEST_TIMEOUT: '等太久了，再试一次',
  DEPENDENCY_UNAVAILABLE: '服务暂时不可用，稍后再试',
  INTERNAL_ERROR: '服务器出了点问题，稍后再试',
};

export function messageOf(error: unknown, fallback = '出错了，稍后再试'): string {
  if (error instanceof CommentError) return MESSAGES[error.code] ?? fallback;
  if (error instanceof TypeError) return '连不上服务器，检查网络后重试';
  return fallback;
}

interface ProblemBody {
  code?: string;
  errors?: { field?: string; code?: string }[];
}

/** 读 problem+json；读不出来就按状态码归一，绝不把响应体直接抛给用户 */
const failure = async (response: Response): Promise<CommentError> => {
  let body: ProblemBody = {};
  try {
    body = (await response.json()) as ProblemBody;
  } catch {
    /* 网关可能返回 HTML 错误页，按状态码走 */
  }

  const code =
    body.code ??
    (response.status === 429
      ? 'RATE_LIMITED'
      : response.status >= 500
        ? 'INTERNAL_ERROR'
        : 'MALFORMED_REQUEST');

  const fields = (body.errors ?? [])
    .filter((item): item is { field: string; code?: string } => Boolean(item?.field))
    .map((item) => ({ field: item.field, code: item.code ?? 'INVALID' }));

  return new CommentError(code, response.status, fields);
};

const request = async <T>(path: string, init?: RequestInit): Promise<T> => {
  const response = await fetch(`${apiBase}${path}`, {
    ...init,
    headers: { Accept: 'application/json', ...init?.headers },
  });

  if (!response.ok) throw await failure(response);
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
};

/** 拼分页查询串：必须带的参数放 extra，cursor / limit 按需补 */
const pageQuery = (options: ListOptions, extra?: Record<string, string>) => {
  const query = new URLSearchParams(extra);
  if (options.cursor) query.set('cursor', options.cursor);
  if (options.limit) query.set('limit', String(options.limit));
  return query.size > 0 ? `?${query.toString()}` : '';
};

/** id 放进路径段前做一次转义，挡掉路径分隔符 */
const pathId = (id: string) => encodeURIComponent(id);

export const commentService: CommentService = {
  async list(subject: Subject, options: ListOptions = {}): Promise<CommentPage> {
    return request<CommentPage>(`/api/v1/comments${pageQuery(options, { subject })}`);
  },

  async replies(commentId: string, options: ListOptions = {}): Promise<CommentPage> {
    return request<CommentPage>(
      `/api/v1/comments/${pathId(commentId)}/replies${pageQuery(options)}`,
    );
  },

  async get(commentId: string): Promise<Comment> {
    return request<Comment>(`/api/v1/comments/${pathId(commentId)}`);
  },

  async create(subject: Subject, draft: CommentDraft, identity: CommentIdentity): Promise<CreatedComment> {
    return request<CreatedComment>('/api/v1/comments', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Idempotency-Key': draft.idempotencyKey,
      },
      body: JSON.stringify({
        subject,
        author: {
          name: identity.name,
          email: identity.email,
          ...(identity.website ? { website: identity.website } : {}),
        },
        body: draft.body,
        ...(draft.parentId ? { parentId: draft.parentId } : {}),
        ...(draft.ownerKey ? { ownerKey: draft.ownerKey } : {}),
      }),
    });
  },

  async remove(commentId: string, deleteToken: string): Promise<void> {
    await request<void>(`/api/v1/comments/${pathId(commentId)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${deleteToken}` },
    });
  },

  async counts(subjects: Subject[]): Promise<Record<string, number>> {
    if (subjects.length === 0) return {};

    /* 一批最多 100 个（后端限制），超了按批切 */
    const batches: Subject[][] = [];
    for (let index = 0; index < subjects.length; index += 100) {
      batches.push(subjects.slice(index, index + 100));
    }

    const pages = await Promise.all(
      batches.map((batch) => {
        const query = new URLSearchParams({ targets: batch.join(',') });
        return request<{ items: { target: string; count: number }[] }>(
          `/api/v1/comments/counts?${query.toString()}`,
        );
      }),
    );

    return Object.fromEntries(
      pages.flatMap((page) => page.items.map((item) => [item.target, item.count])),
    );
  },
};
