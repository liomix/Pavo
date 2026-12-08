/**
 * 指针设置的状态与生效：模式（奶娃 / 系统）· 三档大小。
 *
 * 只落两处 DOM，和 lib/theme 一个规矩「读 → 写」、没有第二套真相：
 *   html[data-cursor-mode]  → 光标组件认它：naiwa 接管，system 完全不接管
 *   --cursor-size           → 光标组件的唯一尺寸旋钮（热点比例跟着它走）
 *
 * 首屏不必内联预套：组件脚本解析到就会读一次；而且光标要等第一次 pointermove
 * 才显形，所以尺寸不会「先画一帧小的再跳大」。
 */
export type CursorMode = 'naiwa' | 'system';
export type CursorSize = 'small' | 'medium' | 'large';

export interface CursorSettings {
  mode: CursorMode;
  size: CursorSize;
}

export const CURSOR_STORAGE_KEY = 'pavo:cursor';

/** 站点默认：奶娃指针 + 32px（也就是三档里的「小」） */
export const defaultCursor: CursorSettings = { mode: 'naiwa', size: 'small' };

/**
 * 三档：2 / 2.5 / 3rem（32 / 40 / 48px）。
 * 写 rem，用户改了根字号也跟着走。
 */
export const cursorSizes: Record<CursorSize, string> = {
  small: '2rem',
  medium: '2.5rem',
  large: '3rem',
};

export function readCursorSettings(): CursorSettings {
  try {
    const raw = localStorage.getItem(CURSOR_STORAGE_KEY);
    if (!raw) return { ...defaultCursor };

    /* 老版本存的是裸字符串（只有模式），平滑迁移成对象 */
    if (raw === 'naiwa' || raw === 'system') return { ...defaultCursor, mode: raw };

    const saved = JSON.parse(raw) as Partial<CursorSettings>;
    const size = saved.size as CursorSize | undefined;
    return {
      mode: saved.mode === 'system' ? 'system' : 'naiwa',
      size: size && size in cursorSizes ? size : defaultCursor.size,
    };
  } catch {
    /* 存储损坏就按默认走 */
    return { ...defaultCursor };
  }
}

/** 写 DOM + 广播：光标组件和设置面板都听这一个事件 */
export function applyCursorSettings(settings: CursorSettings): void {
  const root = document.documentElement;
  root.dataset.cursorMode = settings.mode;
  root.style.setProperty('--cursor-size', cursorSizes[settings.size]);
  window.dispatchEvent(new CustomEvent<CursorSettings>('cursor:change', { detail: settings }));
}

export function saveCursorSettings(settings: CursorSettings): void {
  try {
    localStorage.setItem(CURSOR_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    /* 存不下只影响下次访问，当前这次照样生效 */
  }
  applyCursorSettings(settings);
}
