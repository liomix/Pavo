/**
 * 明暗（日 / 夜）的读写与圆形揭示：全站唯一一份。
 *
 * 全站 token 都用 light-dark() 写（见 design-system/tokens/color.css），
 * 所以「换明暗」只需要改 <html> 的 color-scheme，不换类名、不备第二套变量。
 * 同时把同一个值落到 `html[data-theme]`：给不依赖颜色求值、要按明暗挑资源的
 * CSS 用（壁纸昼夜两套、代码块亮暗配色）。
 *
 * 揭示用 View Transitions：过渡期间只合成两张静止快照，页面本身不重绘，
 * 整站换色才不会卡。代价是**这段时间里活页不绘制** —— 想看见的动画得排在它
 * 之前或之后，不能指望在过渡中播；调用方给的 duration 就是另一条动画的长度，
 * 两段首尾相接，看起来才是一条。
 *
 * 记忆键 pavo:scheme → 'light' | 'dark'；没存过就跟随系统（系统切换时实时跟上）。
 * 首屏由 BaseLayout 的内联脚本提前套一遍（否则浅底会亮一下），这里给交互用；
 * 两边都只做「读 → 写 DOM」，没有第二套真相。
 */

export type Scheme = 'light' | 'dark';

export const SCHEME_STORAGE_KEY = 'pavo:scheme';
/** 明暗切换后广播：背景特效等按明暗启停的模块靠它跟上（首屏由各自初始化时读取） */
export const SCHEME_CHANGE = 'scheme:change';

/** 揭示的缓动：先快后慢，圆收尾时不会显得在赶 */
const EASING = 'cubic-bezier(0.4, 0, 0.2, 1)';

/** 圆形揭示的默认用时 */
export const REVEAL_MS = 600;

/**
 * 熔断：快照迟迟拍不出来就别耗着了。
 * 正常机器 ready 是几十毫秒，走不到这里；无 GPU / 自动化回读这类环境会慢到
 * 一两秒，那时用户看到的是一张冻住的画面，不如干脆落值。
 */
const REVEAL_BREAK_MS = 1200;

/** 连续换色时，上一轮的收尾不能动新一轮写下的状态 */
let generation = 0;

interface ViewTransition {
  ready: Promise<void>;
  finished: Promise<void>;
  skipTransition?: () => void;
}

export function systemScheme(): Scheme {
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function oppositeScheme(scheme: Scheme): Scheme {
  return scheme === 'dark' ? 'light' : 'dark';
}

/** 当前生效的明暗：存过的优先，否则跟随系统 */
export function readScheme(): Scheme {
  try {
    const saved = localStorage.getItem(SCHEME_STORAGE_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    /* 存储不可用就跟随系统 */
  }
  return systemScheme();
}

/** color-scheme 让所有 light-dark() 跟着翻；data-theme 让按明暗换资源的样式跟着翻 */
export function paintScheme(scheme: Scheme): void {
  const root = document.documentElement;
  root.style.colorScheme = scheme;
  root.dataset.theme = scheme;
  window.dispatchEvent(new CustomEvent<{ scheme: Scheme }>(SCHEME_CHANGE, { detail: { scheme } }));
}

export function saveScheme(scheme: Scheme): void {
  try {
    localStorage.setItem(SCHEME_STORAGE_KEY, scheme);
  } catch {
    /* 无痕模式写不进去就算了，本次会话照样生效 */
  }
}

/**
 * 切换明暗，并从 origin 处圆形揭示：
 *  变暗 —— 新（暗）快照 0 → 满，夜幕从按钮里扩出去；
 *  变亮 —— 旧（暗）快照 满 → 0，夜幕收束回按钮。
 *
 * 返回的 Promise 在揭示收尾（或降级落值）时兑现。
 */
export function revealScheme(
  scheme: Scheme,
  origin: Element | null | undefined,
  duration: number = REVEAL_MS,
): Promise<void> {
  /* 存储写入挪到过渡外面：快照回调里只留 DOM 改写，别让同步 I/O 卡住新旧快照之间那一拍 */
  saveScheme(scheme);
  const apply = (): void => paintScheme(scheme);

  const start = startViewTransition();
  if (!start || prefersReducedMotion()) {
    apply();
    return Promise.resolve();
  }

  const toDark = scheme === 'dark';
  const root = document.documentElement;
  /* 变暗动的是新快照（它本来就在上面）；变亮得把暗的旧快照抬到最上层才看得见收敛 */
  const snapshot = toDark ? '::view-transition-new(root)' : '::view-transition-old(root)';

  const round = ++generation;
  const revealFlag = toDark ? 'to-dark' : 'to-light';

  let settle: () => void = () => {};
  const revealed = new Promise<void>((resolve) => {
    settle = resolve;
  });

  let transition: ViewTransition;
  try {
    /* 把 data-scheme-reveal 和 color-scheme / data-theme 塞进同一个更新回调：
       三次根属性改动合并成一次样式重算，而不是在快照前先单独重算一遍全页 */
    transition = start(() => {
      paintScheme(scheme);
      root.dataset.schemeReveal = revealFlag;
    });
  } catch {
    /* 浏览器拒绝开启（例如上一轮还没收尾）：直接切 */
    clear();
    apply();
    return revealed;
  }

  let animating = false;
  let clip: Animation | undefined;
  const breaker = setTimeout(() => {
    if (animating) return;
    try {
      transition.skipTransition?.();
    } catch {
      /* 已经结束的过渡再 skip 会抛，忽略 */
    }
    clear();
  }, REVEAL_BREAK_MS);

  transition.ready
    .then(() => {
      animating = true;

      /* 半径与圆心百分比都以快照层自己的盒子为基准：它铺满布局视口（含滚动条槽），
         而 root.clientWidth 会被 scrollbar-gutter 扣窄 —— 文章页有 10px 滚动条槽时
         直接拿 clientWidth 算会让圆心整体右偏 10px。盒子尺寸只在这里读一次，开销可忽略 */
      const box = getComputedStyle(root, snapshot);
      const width = Number.parseFloat(box.width) || window.innerWidth;
      const height = Number.parseFloat(box.height) || window.innerHeight;
      const { x, y } = centerOf(origin);
      const radius = Math.hypot(Math.max(x, width - x), Math.max(y, height - y));
      const opened = circle(x, y, radius, width, height);
      const closed = circle(x, y, 0, width, height);

      clip = root.animate(
        { clipPath: toDark ? [closed, opened] : [opened, closed] },
        {
          duration,
          easing: EASING,
          pseudoElement: snapshot,
          /* 关键：动画到点后必须保持住最后一帧。默认 fill:none 会把裁剪撤回，
             而过渡收尾还有几毫秒 —— 那几毫秒整张快照露出来，就是一次闪屏 */
          fill: 'forwards',
        },
      );
    })
    .catch(() => {
      /* 被熔断跳过时 ready 会 reject（AbortError），收尾交给 clear */
    });

  /** 收尾：先撤掉裁剪动画，再清状态 —— 顺序反了会有一帧露出整张快照 */
  transition.finished.then(clear, clear);

  return revealed;

  /** 收尾：只清自己这一轮写下的东西，别把新一轮的状态抹掉 */
  function clear(): void {
    clearTimeout(breaker);
    clip?.cancel();
    settle();
    if (round !== generation) return;
    /* 和 View Transition 退场同一个任务里撤掉，宁可合并成一次样式重算，
       也别拖到下一个空闲任务再单独重算一遍全页 */
    delete root.dataset.schemeReveal;
  }
}

/** 圆心：元素中心；元素不可见时退回视口右下角（导航栏那颗按钮的位置） */
function centerOf(origin?: Element | null): { x: number; y: number } {
  if (origin instanceof HTMLElement) {
    const rect = origin.getBoundingClientRect();
    if (rect.width > 0 || rect.height > 0) {
      return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    }
  }
  return { x: window.innerWidth - 24, y: window.innerHeight - 24 };
}

/**
 * 生成 clip-path 的 circle()。
 * 圆心与半径一律用百分比：快照层做合成裁剪时按 backing-store 像素解析 px，
 * 圆心会偏到 1/DPR 处；百分比相对盒子自身解析，任何 DPR 都落在点击位置。
 * 圆的百分比半径按盒子对角线 / √2 解析，所以要反算。
 */
function circle(x: number, y: number, radius: number, width: number, height: number): string {
  if (width > 0 && height > 0) {
    const percent = (radius / Math.hypot(width, height)) * Math.SQRT2 * 100;
    return `circle(${percent}% at ${(x / width) * 100}% ${(y / height) * 100}%)`;
  }
  return `circle(${radius}px at ${x}px ${y}px)`;
}

function startViewTransition(): ((apply: () => void) => ViewTransition) | null {
  /* 用 unknown 中转：部分 TS 版本的 lib.dom 已内置签名，直接交叉会冲突 */
  const doc = document as unknown as {
    startViewTransition?: (apply: () => void) => ViewTransition;
  };
  return typeof doc.startViewTransition === 'function'
    ? doc.startViewTransition.bind(document)
    : null;
}

function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/* 没存过偏好时跟随系统：系统明暗变了，颜色、壁纸、代码高亮一起换（不写回存储） */
window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (event) => {
  try {
    const saved = localStorage.getItem(SCHEME_STORAGE_KEY);
    if (saved === 'light' || saved === 'dark') return;
  } catch {
    /* 存储不可用就按跟随系统处理 */
  }
  paintScheme(event.matches ? 'dark' : 'light');
});
