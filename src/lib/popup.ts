/**
 * 弹窗的开合、定位与动效：全站唯一一份。
 *
 * 打开时从锚点「长出来」，关闭时原路缩回去；所有弹窗（搜索、设置、主题）共用这套。
 *
 * placement 只表达「要不要锚点、贴在哪一边」，不表达坐标：
 *  （不写）                默认：有空间就往右展开
 *  center                  不贴锚点：落在视线上半部（搜索）
 *  right / left / top / bottom   贴锚点的那一侧展开
 *
 * 本站的方向偏好是**偏右**：从左往右读，往右展开才是「更深一层」。
 * 调用方只在想偏离默认时才写方向，写了的也只是「偏好」，装不下照样会翻。
 *
 * 锚点有三种，引擎按它自动决定缝有多宽：
 *  坐标点    → 跟随指针：右键落点（4px）
 *  弹窗元素  → 级联：设置菜单 → 主题弹窗（6px）
 *  其它元素  → 控件：导航按钮、导航栏（10px）
 *
 * 贴锚点时的三步决策：
 *  1. 主轴：按 side 放在那一侧，隔一条缝；
 *  2. 选边：偏好侧放不下就换到对面 —— 两边都放不下时选越界更少的那边；
 *  3. 对齐：交叉轴永远不换向，只对齐锚点的某一条边 —— 锚点靠右就右缘对齐、
 *     靠下就底边对齐（靠哪边就对齐哪边，面板才不会挤向视口中间），
 *     对不齐就换另一条边，最后夹进视口。
 *
 * 交叉轴为什么不能换向：级联面板从「菜单下方」翻到「上方」没有任何语义，
 * 只有「跟锚点齐头、装不下就往下挪」才对得上人的预期。换向成立的前提是两侧对称。
 *
 * 方向（side）优先看调用时给的，其次组件上声明的，最后落到 DEFAULT_SIDE。
 * 位置锚点（anchor）与生长出生点（origin）可以分开：面板挂在工具条下沿，
 * 动画却从按钮里长出来。
 */

const OPEN_MOTION = { duration: 280, easing: 'cubic-bezier(0.2, 0, 0, 1)' };
const CLOSE_MOTION = { duration: 220, easing: 'cubic-bezier(0.4, 0, 1, 1)' };
/**
 * 缝：锚点与面板之间留多宽，看两者有多亲 ——
 *  指针 → 面板  光标本身就是锚点，多一点就像没跟上（4）
 *  面板 → 面板  同一条菜单链，只留一道视觉缝（6）
 *  控件 → 面板  popover 的呼吸，太近会压住按钮的 hover 底（10）
 */
const GAP = { pointer: 4, panel: 6, control: 10 } as const;
/** 离视口边缘的最小留白 */
const EDGE = 8;

/** 全站方向偏好：默认往右展开；右边装不下才翻到左边 */
export const DEFAULT_SIDE: Exclude<PopupSide, 'center'> = 'right';

/** 每个弹窗自己的「出生点」，关闭时照着它缩回去 */
const origins = new WeakMap<HTMLDialogElement, DOMRect>();
const closing = new WeakSet<HTMLDialogElement>();
const observers = new WeakMap<HTMLDialogElement, ResizeObserver>();

/** 按记录下来的锚点把弹窗重新摆一次；内容尺寸变了、但锚点没变时也准 */
function place(dialog: HTMLDialogElement, panel: HTMLElement, options: PopupOpenOptions): void {
  const rect = anchorRect(options.anchor);
  const from = anchorRect(options.origin) ?? rect;
  const side = options.side ?? (dialog.dataset.placement as PopupSide | undefined) ?? DEFAULT_SIDE;

  if (side === 'center' || !rect) resetPlacement(dialog);
  else placeBeside(dialog, panel, rect, side, gapFor(options.anchor), from);
}

/** 盯住面板尺寸：分享弹窗首次打开时占位文案会被生成的图片替换，不重排就会停在旧位置 */
function watchResize(dialog: HTMLDialogElement, panel: HTMLElement, options: PopupOpenOptions): void {
  observers.get(dialog)?.disconnect();

  const observer = new ResizeObserver(() => {
    if (!dialog.open || closing.has(dialog)) return;
    const currentPanel = dialog.querySelector<HTMLElement>('.popup-panel');
    if (currentPanel) place(dialog, currentPanel, options);
  });

  observer.observe(panel);
  observers.set(dialog, observer);
}

export function findPopup(id: string): HTMLDialogElement | null {
  return document.querySelector<HTMLDialogElement>(`dialog[data-popup="${id}"]`);
}

/** 锚点：元素（贴它展开）或屏幕坐标（右键落点） */
export type PopupAnchor = HTMLElement | { x: number; y: number } | null | undefined;

/** 面板相对锚点的方位；center 表示不贴锚点、落在视线上半部 */
export type PopupSide = 'center' | 'right' | 'left' | 'top' | 'bottom';

export interface PopupOpenOptions {
  /** 位置锚点：面板贴在谁身边展开 */
  anchor?: PopupAnchor;
  /** 生长出生点：动画从哪儿长出来，默认与 anchor 相同 */
  origin?: PopupAnchor;
  /** 覆盖方向：触发方比弹窗自己更清楚该往哪边开（导航栏要往下、级联往右） */
  side?: Exclude<PopupSide, 'center'>;
}

export function openPopup(id: string, options: PopupOpenOptions = {}): void {
  const dialog = findPopup(id);
  if (!dialog || dialog.open) return;

  /* data-backdrop="false" 走非模态：没有 ::backdrop 遮罩，也不锁背景页面 */
  if (dialog.dataset.backdrop === 'false') dialog.show();
  else dialog.showModal();

  const panel = dialog.querySelector<HTMLElement>('.popup-panel');
  if (!panel) return;

  const from = anchorRect(options.origin) ?? anchorRect(options.anchor);

  place(dialog, panel, options);
  origins.set(dialog, from ?? panel.getBoundingClientRect());
  watchResize(dialog, panel, options);

  if (!prefersReducedMotion()) {
    const { dx, dy, scale } = growVector(panel, from);
    /* 生长期间面板从触发点掠过指针，命中测试会让下面的条目瞬间 hover 闪一下；
       这段时间内面板不接收指针，动画结束再交还 */
    panel.dataset.entering = '';

    const animation = panel.animate(
      [
        { opacity: 0, transform: `translate(${dx}px, ${dy}px) scale(${scale})` },
        { opacity: 1, transform: 'none' },
      ],
      OPEN_MOTION,
    );

    const release = (): void => {
      delete panel.dataset.entering;
    };
    animation.finished.then(release, release);
  }

  dialog.dispatchEvent(new CustomEvent('popup:opened'));
}

export function closePopup(dialog: HTMLDialogElement): void {
  if (!dialog.open || closing.has(dialog)) return;

  const panel = dialog.querySelector<HTMLElement>('.popup-panel');
  const origin = origins.get(dialog);

  const finish = (): void => {
    dialog.close();
    closing.delete(dialog);
    observers.get(dialog)?.disconnect();
    observers.delete(dialog);
  };

  if (!panel || !origin || prefersReducedMotion()) {
    finish();
    return;
  }

  closing.add(dialog);
  // 让遮罩的 CSS 过渡一起跑起来（面板本身交给 WAAPI）
  dialog.dataset.closing = '';

  const { dx, dy, scale } = growVector(panel, origin);
  const animation = panel.animate(
    [
      { opacity: 1, transform: 'none' },
      { opacity: 0, transform: `translate(${dx}px, ${dy}px) scale(${scale})` },
    ],
    CLOSE_MOTION,
  );

  animation.finished.then(finish, finish);
}

/** 面板与出生点的位移差 + 缩放比；开与关共用同一套算法 */
function growVector(
  panel: HTMLElement,
  origin: DOMRect | null,
): { dx: number; dy: number; scale: number } {
  const target = panel.getBoundingClientRect();
  const from = origin ?? target;
  return {
    dx: from.left + from.width / 2 - (target.left + target.width / 2),
    dy: from.top + from.height / 2 - (target.top + target.height / 2),
    scale: Math.min(1, Math.max(0.08, from.width / target.width)),
  };
}

function anchorRect(anchor: PopupAnchor): DOMRect | null {
  if (!anchor) return null;
  return anchor instanceof HTMLElement
    ? anchor.getBoundingClientRect()
    : new DOMRect(anchor.x, anchor.y, 0, 0);
}

/** 缝由锚点决定：指针最紧、级联次之、控件最松（数值见 GAP） */
function gapFor(anchor: PopupAnchor): number {
  if (!anchor) return GAP.control;
  if (!(anchor instanceof HTMLElement)) return GAP.pointer;
  // 锚点是另一只弹窗 → 这是级联，两块面板之间只留一道缝
  return anchor.matches('dialog[data-popup]') ? GAP.panel : GAP.control;
}

/** 回到 CSS 的默认位置（视线上半部居中）：清掉上一次贴锚点留下的 left/top */
function resetPlacement(dialog: HTMLDialogElement): void {
  delete dialog.dataset.placed;
  dialog.style.removeProperty('left');
  dialog.style.removeProperty('top');
}

/**
 * 贴锚点展开，三步决策：
 *  1. 主轴：按 side 放在那一侧，隔一条缝（缝宽由 gapFor 按锚点身份给）；
 *  2. 选边：偏好侧放不下就换到对面 —— 两边都放不下时选越界更少的那边；
 *  3. 对齐：交叉轴只对齐 + 推行，绝不换向；对齐哪条边看触发器偏向视口哪半边。
 * 坐标点没有大小，跟随指针时两个方向都让一条缝。
 */
function placeBeside(
  dialog: HTMLDialogElement,
  panel: HTMLElement,
  anchor: DOMRect,
  side: Exclude<PopupSide, 'center'>,
  gap: number,
  origin: DOMRect | null,
): void {
  // 量的是版面尺寸，不吃动画里的 scale
  const width = panel.offsetWidth;
  const height = panel.offsetHeight;
  const maxX = window.innerWidth - width - EDGE;
  const maxY = window.innerHeight - height - EDGE;

  const pointer = anchor.width === 0 && anchor.height === 0;
  const sameLevel = pointer ? gap : 0;

  /* 交叉轴对齐哪条边：触发器偏右就对齐右缘、偏下就对齐底边。
     反过来的话，面板会从锚点朝视口中间倒，把锚点甩在身后 */
  const from = origin ?? anchor;
  const leanRight = from.left + from.width / 2 > window.innerWidth / 2;
  const leanDown = from.top + from.height / 2 > window.innerHeight / 2;

  let x: number;
  let y: number;

  if (side === 'right' || side === 'left') {
    const beside = side === 'right' ? anchor.right + gap : anchor.left - width - gap;
    const opposite = side === 'right' ? anchor.left - width - gap : anchor.right + gap;
    x = pickSide(beside, opposite, EDGE, maxX);

    const top = anchor.top + sameLevel;
    const bottom = anchor.bottom - height - sameLevel;
    y = leanDown ? pickSide(bottom, top, EDGE, maxY) : pickSide(top, bottom, EDGE, maxY);
  } else {
    const beside = side === 'bottom' ? anchor.bottom + gap : anchor.top - height - gap;
    const opposite = side === 'bottom' ? anchor.top - height - gap : anchor.bottom + gap;
    y = pickSide(beside, opposite, EDGE, maxY);

    const left = anchor.left + sameLevel;
    const right = anchor.right - width - sameLevel;
    x = leanRight ? pickSide(right, left, EDGE, maxX) : pickSide(left, right, EDGE, maxX);
  }

  dialog.dataset.placed = '';
  dialog.style.left = `${Math.round(clamp(x, EDGE, maxX))}px`;
  dialog.style.top = `${Math.round(clamp(y, EDGE, maxY))}px`;
}

/**
 * 主轴选边：偏好侧放得下就用它（平局也算放得下）；只有对面明显更宽裕时才换向。
 * 「越界多少」按像素算，所以两边都装不下时，面板会往空间大的那边倒。
 */
function pickSide(preferred: number, opposite: number, min: number, max: number): number {
  const overflow = (value: number): number =>
    Math.max(0, min - value) + Math.max(0, value - max);
  return overflow(opposite) < overflow(preferred) ? opposite : preferred;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(value, Math.max(min, max)));
}

function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
