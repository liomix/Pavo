/**
 * 弹窗的开合与动效：全站唯一一份。
 *
 * 打开时从触发点「长出来」，关闭时原路缩回去；触发点优先用打开它的那个按钮，
 * 拿不到就退化成原地放大淡入。所有弹窗（搜索、主题设置、以后的设置）共用这套。
 *
 * 定位有两种：
 *  - center（默认）  上部居中
 *  - anchor         贴着触发按钮的左侧展开（顶部对齐按钮下沿），越界自动收回视口内
 */

const OPEN_MOTION = { duration: 280, easing: 'cubic-bezier(0.2, 0, 0, 1)' };
const CLOSE_MOTION = { duration: 220, easing: 'cubic-bezier(0.4, 0, 1, 1)' };
/** 按钮与面板之间的缝 */
const GAP = 10;
/** 离视口边缘的最小留白 */
const EDGE = 8;

/** 每个弹窗自己的「出生点」，关闭时照着它缩回去 */
const origins = new WeakMap<HTMLDialogElement, DOMRect>();
const closing = new WeakSet<HTMLDialogElement>();

export function findPopup(id: string): HTMLDialogElement | null {
  return document.querySelector<HTMLDialogElement>(`dialog[data-popup="${id}"]`);
}

export function openPopup(id: string, trigger?: HTMLElement | null): void {
  const dialog = findPopup(id);
  if (!dialog || dialog.open) return;

  dialog.showModal();

  const panel = dialog.querySelector<HTMLElement>('.popup-panel');
  if (!panel) return;

  if (dialog.dataset.placement === 'anchor' && trigger) {
    anchorToPanel(dialog, panel, trigger);
  }

  const origin = trigger?.getBoundingClientRect() ?? null;
  origins.set(dialog, origin ?? panel.getBoundingClientRect());

  if (!prefersReducedMotion()) {
    const { dx, dy, scale } = growVector(panel, origin);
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

/** 贴着按钮左侧展开：右边缘离按钮 10px，顶边对齐按钮下沿；越界就收回视口内 */
function anchorToPanel(dialog: HTMLDialogElement, panel: HTMLElement, trigger: HTMLElement): void {
  const anchor = trigger.getBoundingClientRect();
  const box = panel.getBoundingClientRect();

  const left = clamp(anchor.left - box.width - GAP, EDGE, window.innerWidth - box.width - EDGE);
  const top = clamp(anchor.bottom + GAP, EDGE, window.innerHeight - box.height - EDGE);

  dialog.style.margin = '0';
  dialog.style.left = `${Math.round(left)}px`;
  dialog.style.top = `${Math.round(top)}px`;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(value, Math.max(min, max)));
}

function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
