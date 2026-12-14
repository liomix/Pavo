/**
 * 沉浸式阅读的状态层：全站唯一碰 `html[data-immersive]` 的地方。
 *
 * 和主题同一套分工：状态落在根属性上，样式只认属性，入口按钮只调这里 ——
 * 模式本身不认识任何一个组件，要隐藏的外壳自己挂 `data-immersive="hide"`。
 *
 * 只在文章页（`html[data-page="post"]`）与桌面档（≥80rem）成立：
 * 窄屏本来就没有侧栏可收，沉浸无从谈起，跨断点时自动退出。
 *
 * 进出还带两件必须做的事：进时回到文章顶部（类 PDF），出时回到原来的位置。
 * 沉浸期间页面标签不能记这次滚动 —— 那件事由 tab-navigation 的 rememberScroll 让路。
 */

const ATTRIBUTE = 'data-immersive';
/** 目录抽屉是否展开：和沉浸态分开两个位，收目录不该退出沉浸 */
const TOC_ATTRIBUTE = 'data-immersive-toc';
const STORAGE_KEY = 'pavo:immersive';
const DESKTOP = '(min-width: 80rem)';
/** 状态变化：入口按钮与目录开关靠它同步 aria-pressed 与提示文案 */
export const IMMERSIVE_CHANGE = 'immersive:change';

const root = () => document.documentElement;
const supported = () => root().dataset.page === 'post' && matchMedia(DESKTOP).matches;

/** 进入前读到哪儿，退出时回到这里 */
let previousScroll = 0;
let bound = false;

export function isImmersive(): boolean {
  return root().hasAttribute(ATTRIBUTE);
}

export function isTocOpen(): boolean {
  return root().hasAttribute(TOC_ATTRIBUTE);
}

function persist(on: boolean): void {
  try {
    localStorage.setItem(STORAGE_KEY, on ? '1' : '0');
  } catch {
    /* 隐私模式写不进去就算了，这一次仍然生效 */
  }
}

function announce(): void {
  document.dispatchEvent(
    new CustomEvent(IMMERSIVE_CHANGE, { detail: { on: isImmersive(), toc: isTocOpen() } }),
  );
}

/**
 * 换形交给 View Transition 接住：列宽与外壳是一起变的，硬切会像闪一下。
 * 减弱动画或不支持时直接落 —— 属性本身才是状态，动画只是过场。
 */
function morph(apply: () => void): void {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !document.startViewTransition) {
    apply();
    return;
  }
  document.startViewTransition(apply);
}

export function enterImmersive(remember = true): void {
  if (isImmersive() || !supported()) return;

  previousScroll = window.scrollY;
  morph(() => {
    root().setAttribute(ATTRIBUTE, '');
    /* 类 PDF：进去就把目录展开，读完一节直接跳 */
    root().setAttribute(TOC_ATTRIBUTE, '');
    window.scrollTo({ top: 0, behavior: 'instant' });
    if (remember) persist(true);
    announce();
  });
}

export function exitImmersive(remember = true): void {
  if (!isImmersive()) return;

  /* 先记下来：换形回调里滚动位置会被正文高度变化带走 */
  const top = previousScroll;
  morph(() => {
    root().removeAttribute(ATTRIBUTE);
    /* 目录状态不跨次留存：下次进来还是默认展开 */
    root().removeAttribute(TOC_ATTRIBUTE);
    window.scrollTo({ top, behavior: 'instant' });
    if (remember) persist(false);
    announce();
  });
}

export function toggleImmersive(): void {
  if (isImmersive()) exitImmersive();
  else enterImmersive();
}

/** 收 / 开目录抽屉：只动第二个位，正文让位的宽度由 CSS 跟着这个属性走 */
export function toggleImmersiveToc(): void {
  if (!isImmersive()) return;
  root().toggleAttribute(TOC_ATTRIBUTE);
  announce();
}

/**
 * 让页面状态和存下来的偏好对齐。
 * 首帧通常已经由 head 里的内联脚本打过属性（防闪），这里只兜住窄屏残留与存储损坏。
 */
export function applyImmersivePreference(): void {
  let stored = false;
  try {
    stored = localStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    /* 读不到就当没开过 */
  }

  if (stored && !isImmersive()) {
    enterImmersive(false);
  } else if (!stored && isImmersive()) {
    exitImmersive(false);
  } else if (stored && isImmersive() && !isTocOpen()) {
    /* 首帧脚本只管沉浸态那一位；目录展开在这里补齐，别让人进来看到空档 */
    root().setAttribute(TOC_ATTRIBUTE, '');
    announce();
  }
}

/** Esc 退出、跨断点退出、目录开关。入口按钮挂载时调一次，重复调用无副作用。 */
export function bindImmersive(): void {
  if (bound) return;
  bound = true;

  matchMedia(DESKTOP).addEventListener('change', (event) => {
    if (!event.matches) exitImmersive(false);
  });

  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !isImmersive()) return;
    /* 弹窗开着时 Esc 先归弹窗，别顺手把人从沉浸态里踢出来 */
    if (document.querySelector('dialog[open]')) return;
    exitImmersive();
  });

  /* 目录开关：抽屉里的 × 与悬浮那颗按钮是同一个动作，用属性委托，谁都能挂 */
  document.addEventListener('click', (event) => {
    const trigger = (event.target as Element | null)?.closest('[data-immersive-toc-toggle]');
    if (!trigger) return;
    toggleImmersiveToc();
  });

  applyImmersivePreference();
}
