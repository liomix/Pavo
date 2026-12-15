/**
 * 评论的领域类型：只描述「界面上要什么」，不描述后端怎么存。
 *
 * 后端返回的 DTO 在 `api.ts` 里映射成这里的形状，所以换后端只动那一个文件；
 * 列表、渲染、状态三层都只认这些类型。
 */

/** 评论 / 点赞共同挂靠的对象类型 */
export type SubjectKind = 'post' | 'dynamic' | 'guestbook' | 'comment';

/** 后端统一的锚点：`kind:id`，动态是 `dynamic:<id>`，文章是 `post:<slug>` */
export type Subject = `${SubjectKind}:${string}`;

/** 一条评论，服务端返回的样子（字段与 openapi 的 Comment 对齐） */
export interface Comment {
  id: string;
  subject: Subject;
  /** null 表示顶层评论 */
  parentId: string | null;
  /** 所属楼（顶层评论）的 id；顶层为 null */
  rootId?: string | null;
  author: {
    name: string;
    /** 没留就是空串 */
    website: string;
    /** 站长本人：由后端在创建时判定并存下 */
    isOwner: boolean;
  };
  /** Markdown 源：表情是 `:huoying/hy-1:` 这样的短码，图片是 `![](url)` */
  body: string;
  /** 只可能是 approved 以外的值时界面要能容忍（后端可能新增状态） */
  status: string;
  /** RFC 3339，UTC */
  createdAt: string;
  updatedAt: string;
}

/** 一页评论；`nextCursor` 为 null 表示到底了 */
export interface CommentPage {
  items: Comment[];
  nextCursor: string | null;
}

/** 读者身份：只存在浏览器里，提交时随请求发一次 */
export interface CommentIdentity {
  name: string;
  email: string;
  website?: string;
}

/** 待提交的内容 */
export interface CommentDraft {
  body: string;
  parentId?: string | null;
  /** 同一次提交的所有重试必须复用同一个键，服务端才认得出是重试而不是新评论 */
  idempotencyKey: string;
  /** 仅当作者邮箱是站长地址时需要的站长密钥 */
  ownerKey?: string;
}

/** 创建成功时后端额外给一张「删除凭据」，只出现这一次 */
export interface CreatedComment extends Comment {
  deleteToken: string;
}

export interface ListOptions {
  cursor?: string | null;
  limit?: number;
}

/**
 * 评论服务：对外契约里的公开 / 作者接口都收口到这里。
 *
 * 换成 Waline / Twikoo / 自建 API，只换实现，不改调用方。
 * 审核改状态 PATCH /comments/{id}/status 属于后台接口，不放进面向读者的服务。
 */
export interface CommentService {
  /** 列出一个 subject 的评论（最新在前，游标分页） */
  list(subject: Subject, options?: ListOptions): Promise<CommentPage>;
  /** 一条顶层评论下的回复（最早在前，游标分页） */
  replies(commentId: string, options?: ListOptions): Promise<CommentPage>;
  /** 单条评论（未审核的对外 404） */
  get(commentId: string): Promise<Comment>;
  /** 发表评论，返回评论与一次性 deleteToken */
  create(subject: Subject, draft: CommentDraft, identity: CommentIdentity): Promise<CreatedComment>;
  /** 用作者 deleteToken 删除自己那一条评论 */
  remove(commentId: string, deleteToken: string): Promise<void>;
  /** 批量取每个对象（文章 / 动态 / 留言 / 评论）的已批准评论数，卡片显示用 */
  counts(subjects: Subject[]): Promise<Record<string, number>>;
}
