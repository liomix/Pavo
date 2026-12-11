/**
 * 评论身份的存放处：只读写 localStorage，不碰界面。
 *
 * 身份以前埋在面板顶栏组件的脚本里，只有它自己能读 —— 但发评论的那一头
 * 也要用它。搬到这里之后，顶栏只管「怎么问」，这里只管「存在哪」。
 *
 * 邮箱只用于认领头像与接收回复提醒，后端不会公开；`website` 目前界面上没有入口，
 * 类型里留着，接上站点字段时不必再改协议。
 */
export interface CommentIdentity {
  name: string;
  email: string;
  website?: string;
}

const STORAGE_KEY = 'pavo:comment-identity';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const isValidEmail = (value: string) => EMAIL_PATTERN.test(value.trim());

export function readIdentity(): CommentIdentity | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;

    const parsed = JSON.parse(raw) as Partial<CommentIdentity>;
    const name = parsed.name?.trim() ?? '';
    const email = parsed.email?.trim() ?? '';
    if (!name || !email) return null;

    return { name, email, ...(parsed.website?.trim() ? { website: parsed.website.trim() } : {}) };
  } catch {
    return null;
  }
}

export function writeIdentity(identity: CommentIdentity): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(identity));
  } catch {
    /* 无痕模式写不进去也照样能用，只是下次要重填 */
  }
  document.dispatchEvent(new CustomEvent<CommentIdentity>('comment:identity-change', { detail: identity }));
}

/** 身份变更时通知：顶栏刷新自己，面板决定能不能发 */
export function onIdentityChange(listener: (identity: CommentIdentity) => void): () => void {
  const handler = (event: Event) => listener((event as CustomEvent<CommentIdentity>).detail);
  document.addEventListener('comment:identity-change', handler);
  return () => document.removeEventListener('comment:identity-change', handler);
}
