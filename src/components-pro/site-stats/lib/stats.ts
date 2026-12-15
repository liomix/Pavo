/**
 * 站点统计的核心行为：页面访问上报、站点统计广播、文章浏览量读写。
 *
 * 组件只管渲染与触发；「一次页面加载只记一次访问」「文章打开记一次阅读量」
 * 这类规则都收在这里。
 */
import { getVisitorId } from '@/lib/visitor';
import { statsService, type SiteStats } from './api';

/** 站点累计数据变化时派发；detail 为最新 SiteStats */
export const SITE_STATS_EVENT = 'site-stats:change';

interface VisitWindow {
  __pavoSiteVisit?: Promise<SiteStats | null>;
  __pavoPostViews?: Map<string, Promise<number | null>>;
}

const host = () => window as unknown as VisitWindow;

const publishSiteStats = (stats: SiteStats) => {
  document.dispatchEvent(new CustomEvent<SiteStats>(SITE_STATS_EVENT, { detail: stats }));
};

/**
 * 上报一次页面访问并返回更新后的站点统计。
 *
 * 同一页面里多个组件（全局 tracker、统计卡）都调它，共享同一个 Promise，
 * 所以一次页面加载只会发一次 POST；失败时退回只读取当前值，不重复上报。
 */
export function recordSiteVisit(): Promise<SiteStats | null> {
  const store = host();
  if (store.__pavoSiteVisit) return store.__pavoSiteVisit;

  store.__pavoSiteVisit = (async () => {
    try {
      const stats = await statsService.recordVisit(getVisitorId());
      publishSiteStats(stats);
      return stats;
    } catch {
      try {
        const stats = await statsService.getSiteStats();
        publishSiteStats(stats);
        return stats;
      } catch {
        return null;
      }
    }
  })();

  return store.__pavoSiteVisit;
}

/** 批量读取文章浏览量；失败的 slug 直接缺席，调用方保留占位即可 */
export async function loadPostViews(slugs: string[]): Promise<Record<string, number>> {
  try {
    return await statsService.getPostViews(slugs);
  } catch {
    return {};
  }
}

/**
 * 文章页打开时记一次阅读量，返回最新值。
 * 同一个 slug 在一次页面生命周期内只记一次，避免重复组件挂载刷两遍。
 */
export function recordPostView(slug: string): Promise<number | null> {
  const store = host();
  if (!store.__pavoPostViews) store.__pavoPostViews = new Map();

  const existing = store.__pavoPostViews.get(slug);
  if (existing) return existing;

  const task = (async () => {
    try {
      const result = await statsService.recordPostView(slug);
      return result.views;
    } catch {
      try {
        const counts = await statsService.getPostViews([slug]);
        return counts[slug] ?? null;
      } catch {
        return null;
      }
    }
  })();

  store.__pavoPostViews.set(slug, task);
  return task;
}
