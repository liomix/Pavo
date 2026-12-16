import { defaultWallpapers, wallpapers, type WallpaperTheme } from '@/config/wallpaper';

/**
 * 站点壁纸的选择状态：白天、夜晚各记一张，落两处：
 *   html[data-wallpaper-light] / html[data-wallpaper-dark] → Wallpaper.astro 只认属性显隐
 *   localStorage pavo:wallpaper                            → 下次进站由 BaseLayout 首帧脚本预套
 *
 * 首帧脚本与这里语义一一对应（只是那边没法等模块加载），两边都只做「读 → 写 DOM」。
 */
export type WallpaperSelection = Record<WallpaperTheme, string>;

export const WALLPAPER_STORAGE_KEY = 'pavo:wallpaper';
/** 选择变化：设置面板以外的入口（如以后的快捷切换）靠它回读 */
export const WALLPAPER_CHANGE = 'wallpaper:change';

export const defaultWallpaperSelection: WallpaperSelection = { ...defaultWallpapers };

/** 只认目录里真实存在、且属于该主题的 id，其余回落到该主题默认壁纸 */
function pick(theme: WallpaperTheme, id: unknown): string {
  return wallpapers.some((option) => option.theme === theme && option.id === id)
    ? (id as string)
    : defaultWallpapers[theme];
}

export function readWallpaperSelection(): WallpaperSelection {
  try {
    const raw = localStorage.getItem(WALLPAPER_STORAGE_KEY);
    const saved = raw ? (JSON.parse(raw) as Partial<Record<WallpaperTheme, unknown>>) : {};
    return { light: pick('light', saved.light), dark: pick('dark', saved.dark) };
  } catch {
    /* 存储损坏就按默认走 */
    return { ...defaultWallpaperSelection };
  }
}

export function applyWallpaperSelection(selection: WallpaperSelection): void {
  const root = document.documentElement;
  root.dataset.wallpaperLight = selection.light;
  root.dataset.wallpaperDark = selection.dark;
  window.dispatchEvent(
    new CustomEvent<WallpaperSelection>(WALLPAPER_CHANGE, { detail: { ...selection } }),
  );
}

export function saveWallpaperSelection(selection: WallpaperSelection): void {
  try {
    localStorage.setItem(WALLPAPER_STORAGE_KEY, JSON.stringify(selection));
  } catch {
    /* 存不下只影响下次访问，当前这次照样生效 */
  }
  applyWallpaperSelection(selection);
}
