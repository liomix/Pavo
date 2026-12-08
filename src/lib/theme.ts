/**
 * 外观设置的状态与落盘：色相 · 三处透明度 · 卡片样式/边框。
 *
 * 全部落成 CSS 变量 / data 属性，不额外维护主题类名：
 *  - 色相      → --hue
 *  - 卡片透明度 → --card-transparent-opacity（token 要「不透明度」，所以取反）
 *  - 背景透明度 → --wallpaper-blur-max（100% = 0px 模糊，0% = 20px；越高越清楚）
 *  - 弹窗透明度 → --popup-alpha（弹窗底的 alpha）
 *  - 卡片样式   → <html data-card-style> / [data-card-border]（CSS 里派生，见 tokens/color.css）
 *
 * 首屏由 BaseLayout 的内联脚本提前套一遍，避免浅底闪一下；
 * 这里这份给设置面板用，两边都只做「读 → 写 DOM」，没有第二套真相。
 */

export interface ThemeSettings {
  /** 色相旋钮（--hue），0–360 */
  hue: number;
  /** 三处透明度，0–100：数值越大越透（和滑块方向一致） */
  transparency: {
    card: number;
    background: number;
    popup: number;
  };
  /** 卡片底：玻璃（半透明）/ 实心（不透明） */
  cardStyle: 'glass' | 'solid';
  /** 卡片是否描边（参考站的「卡片边框」开关） */
  cardBorder: boolean;
}

export type TransparencyKey = keyof ThemeSettings['transparency'];

export const THEME_STORAGE_KEY = 'pavo:theme';

export const defaultTheme: ThemeSettings = {
  hue: 165,
  transparency: { card: 40, background: 30, popup: 20 },
  cardStyle: 'glass',
  cardBorder: false,
};

/** 每个透明度滑块的上限：卡片太透就读不下去了 */
export const transparencyLimits: Record<TransparencyKey, number> = {
  card: 85,
  background: 100,
  popup: 100,
};

export function readTheme(): ThemeSettings {
  try {
    const raw = localStorage.getItem(THEME_STORAGE_KEY);
    if (!raw) return structuredClone(defaultTheme);

    const saved = JSON.parse(raw) as Partial<ThemeSettings> & { transparency?: unknown };

    /* 老版本只存了一个数字，平滑迁移成「卡片透明度」 */
    const transparency =
      typeof saved.transparency === 'number'
        ? { ...defaultTheme.transparency, card: saved.transparency }
        : { ...defaultTheme.transparency, ...(saved.transparency ?? {}) };

    return {
      hue: typeof saved.hue === 'number' ? saved.hue : defaultTheme.hue,
      transparency,
      cardStyle: saved.cardStyle === 'solid' ? 'solid' : 'glass',
      cardBorder: saved.cardBorder === true,
    };
  } catch {
    return structuredClone(defaultTheme);
  }
}

export function saveTheme(theme: ThemeSettings): void {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify(theme));
  } catch {
    /* 隐私模式下写入会抛错，当次效果仍然生效 */
  }
}

/** 只负责「写进 DOM」，不读也不存 —— 首屏脚本与设置面板共用这一份语义 */
export function applyTheme(theme: ThemeSettings): void {
  const root = document.documentElement;

  root.style.setProperty('--hue', String(theme.hue));

  const { card, background, popup } = theme.transparency;
  root.style.setProperty('--card-transparent-opacity', alpha(card));
  /* 背景透明度 = 壁纸模糊的反向刻度：0% 最糊（20px），100% 完全清晰 */
  root.style.setProperty('--wallpaper-blur-max', `${(((100 - background) / 100) * 20).toFixed(1)}px`);
  root.style.setProperty('--popup-alpha', `${100 - popup}%`);

  root.dataset.cardStyle = theme.cardStyle;
  root.toggleAttribute('data-card-border', theme.cardBorder);
}

/** 透明度 → alpha：100 完全透明，0 完全不透明 */
function alpha(transparency: number): string {
  return ((100 - transparency) / 100).toFixed(2);
}
