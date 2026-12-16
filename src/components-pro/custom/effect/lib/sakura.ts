/**
 * 樱花特效的配置与开关：组件只管画，状态从这里读写。
 * 开关存 localStorage（pavo:sakura），变化时广播 pavo:sakura-toggle。
 */
export const SAKURA_STORAGE_KEY = 'pavo:sakura';
export const SAKURA_TOGGLE_EVENT = 'pavo:sakura-toggle';

/** 与参考站同一套数值：数量 / 尺寸倍数 / 不透明度 / 每帧（60fps）速度 —— 绘制时折算成每秒 */
export const SAKURA_CONFIG = {
  count: 21,
  baseSize: 40,
  size: { min: 0.5, max: 1.1 },
  opacity: { min: 0.3, max: 0.9 },
  speed: {
    horizontal: { min: -1.7, max: -1.2 },
    vertical: { min: 1.5, max: 2.2 },
    rotation: 0.03,
    fade: 0.0003,
  },
} as const;

/** 读开关：localStorage 优先，没记录过就用传入的缺省值 */
export function readSakuraEnabled(fallback: boolean): boolean {
  try {
    const stored = localStorage.getItem(SAKURA_STORAGE_KEY);
    return stored === null ? fallback : stored === 'true';
  } catch {
    return fallback;
  }
}

export function setSakuraEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(SAKURA_STORAGE_KEY, enabled ? 'true' : 'false');
  } catch {
    /* 隐私模式写不进去就算了，这一次仍然生效 */
  }
  window.dispatchEvent(new CustomEvent(SAKURA_TOGGLE_EVENT, { detail: { enabled } }));
}
