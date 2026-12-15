/**
 * 「哪些评论是我发的」—— 后端不认匿名读者，所以这件事只能浏览器自己记。
 *
 * 两条用途：气泡靠右（own）、以及以后要删自己的评论时出示 deleteToken。
 * 按 subject 分组存放，键是评论 id；只留最近 50 条，免得太久以后 localStorage 涨满。
 */
const STORAGE_KEY = 'pavo:comment-mine';
const PER_THREAD = 50;

type Mine = Record<string, Record<string, string>>;

const readAll = (): Mine => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Mine) : {};
  } catch {
    return {};
  }
};

const writeAll = (mine: Mine) => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(mine));
  } catch {
    /* 存不下就退化成「刷新后不再高亮」，不影响发评论 */
  }
};

export function rememberMine(subject: string, id: string, deleteToken: string): void {
  const all = readAll();
  const thread = all[subject] ?? {};

  thread[id] = deleteToken;

  const ids = Object.keys(thread);
  if (ids.length > PER_THREAD) {
    for (const stale of ids.slice(0, ids.length - PER_THREAD)) delete thread[stale];
  }

  all[subject] = thread;
  writeAll(all);
}

export function forgetMine(subject: string, id: string): void {
  const all = readAll();
  if (all[subject]) {
    delete all[subject][id];
    writeAll(all);
  }
}

export const isMine = (subject: string, id: string) => Boolean(readAll()[subject]?.[id]);

export const deleteTokenOf = (subject: string, id: string) => readAll()[subject]?.[id] ?? null;
