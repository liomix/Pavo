import { searchImages } from './search';

/**
 * 远程封面的浏览器运行时：
 *   · SSR 先把默认封面渲染出来，这里在页面空闲后按关键词聚合搜索外链图；
 *   · 候选图先预加载确认能显示，再替换 <img> 的 src（直接外链，不落盘）；
 *   · 解析结果写 localStorage（按 slug 缓存 7 天），下次访问直接换图、不再请求 API；
 *   · 全部失败就保持默认封面，不抛错、不阻塞页面。
 */
const CACHE_PREFIX = 'pavo:remote-cover:';
const CACHE_TTL = 7 * 24 * 60 * 60 * 1000;
const PRELOAD_TIMEOUT = 8_000;
const MAX_CANDIDATES = 4;
const CONCURRENCY = 2;

const pending = new Map<string, Promise<string | null>>();

const cacheKey = (slug: string) => `${CACHE_PREFIX}${slug}`;

function readCache(slug: string): string | null {
  try {
    const raw = localStorage.getItem(cacheKey(slug));
    if (!raw) return null;
    const entry = JSON.parse(raw) as { url?: string; at?: number };
    if (!entry.url || typeof entry.at !== 'number' || Date.now() - entry.at > CACHE_TTL) {
      localStorage.removeItem(cacheKey(slug));
      return null;
    }
    return entry.url;
  } catch {
    return null;
  }
}

function writeCache(slug: string, url: string): void {
  try {
    localStorage.setItem(cacheKey(slug), JSON.stringify({ url, at: Date.now() }));
  } catch {
    /* 隐私模式写不进去就算了，本次仍然生效 */
  }
}

/** 预加载：外链可能挂掉 / 防盗链，确认浏览器真能显示再换 src，避免卡片闪裂图 */
function preload(url: string): Promise<boolean> {
  return new Promise((resolve) => {
    const probe = new Image();
    const finish = (ok: boolean) => {
      probe.onload = null;
      probe.onerror = null;
      resolve(ok);
    };
    const timer = window.setTimeout(() => finish(false), PRELOAD_TIMEOUT);
    probe.onload = () => {
      clearTimeout(timer);
      finish(true);
    };
    probe.onerror = () => {
      clearTimeout(timer);
      finish(false);
    };
    probe.referrerPolicy = 'no-referrer';
    probe.src = url;
  });
}

async function findCover(queries: string[]): Promise<string | null> {
  if (queries.length === 0) return null;

  const key = queries.join('\u0000');
  const inFlight = pending.get(key);
  if (inFlight) return inFlight;

  const task = (async () => {
    const candidates = await searchImages(queries);
    for (const candidate of candidates.slice(0, MAX_CANDIDATES)) {
      if (await preload(candidate.url)) return candidate.url;
    }
    return null;
  })().catch(() => null);

  pending.set(key, task);
  return task;
}

function parseQueries(raw: string | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : [];
  } catch {
    return [];
  }
}

function swap(img: HTMLImageElement, slug: string, url: string): void {
  if (url === img.src) return;
  img.src = url;
  img.dataset.remoteCover = 'done';
  writeCache(slug, url);
}

/** 限并发队列：别让同屏多张卡片同时把公共图库 API 打到限流 */
function createQueue(limit: number) {
  let active = 0;
  const waiting: (() => void)[] = [];

  return async function run<T>(task: () => Promise<T>): Promise<T> {
    if (active >= limit) {
      await new Promise<void>((resolve) => waiting.push(resolve));
    }
    active++;
    try {
      return await task();
    } finally {
      active--;
      waiting.shift()?.();
    }
  };
}

export function hydrateRemoteCovers(): void {
  const images = Array.from(
    document.querySelectorAll<HTMLImageElement>('img[data-remote-cover]'),
  );
  if (images.length === 0) return;

  const run = createQueue(CONCURRENCY);

  for (const img of images) {
    const slug = img.dataset.coverSlug;
    const queries = parseQueries(img.dataset.coverQueries);
    if (!slug || queries.length === 0) continue;

    const cached = readCache(slug);
    if (cached) {
      /* 命中缓存也预加载一下，挂了就当没缓存继续重新搜 */
      void preload(cached).then((ok) => {
        if (ok) swap(img, slug, cached);
        else void run(() => findCover(queries)).then((url) => url && swap(img, slug, url));
      });
      continue;
    }

    const start = () => {
      void run(() => findCover(queries)).then((url) => {
        if (url) swap(img, slug, url);
      });
    };

    if (typeof globalThis.requestIdleCallback === 'function') {
      globalThis.requestIdleCallback(start, { timeout: 2_000 });
    } else {
      setTimeout(start, 300);
    }
  }
}
