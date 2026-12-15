/**
 * 浏览器访客标识：后端点赞按 (subject, visitorId) 去重，不需要账号。
 *
 * 生成一次存 localStorage，同一浏览器里刷新、重开都还是同一个人；
 * 存不进去（隐私模式）就退化成当前页面的内存 id，至少同一页里点一次算一次。
 * 字符集与长度按后端 `like.ValidateVisitorID` 的要求来。
 */
const STORAGE_KEY = 'pavo:visitor-id';
const VALID = /^[A-Za-z0-9._-]{8,128}$/;

let memory = '';

const mint = (): string => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `v-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
};

export function getVisitorId(): string {
  if (memory) return memory;

  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved && VALID.test(saved)) {
      memory = saved;
      return memory;
    }
  } catch {
    /* 读不到就重新生成 */
  }

  memory = mint();
  try {
    localStorage.setItem(STORAGE_KEY, memory);
  } catch {
    /* 写不进去也没关系，本次页面内复用内存值 */
  }
  return memory;
}
