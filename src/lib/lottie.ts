/**
 * Lottie 播放控制。
 *
 * 渲染结构归 LottieIcon（它只负责把 [data-lottie] 挂到页面上），这里只管三件事：
 *  1. 懒加载 lottie-web —— 动态 import 成独立 chunk，首屏不等解析器；
 *  2. 按宿主元素缓存 AnimationItem —— 同一个节点只解析一次，交互方随时可取；
 *  3. 提供播放语义 —— 循环 / 单次 / 反序 / 停止，调用方不用碰 lottie 的 API。
 *
 * 交互侧的写法就是一句 `void playOnce(host)`；动画还没加载完也会等它就绪再播。
 */
import type { AnimationItem } from 'lottie-web';

/** 1 正序，-1 倒序 */
export type PlayDirection = 1 | -1;

const instances = new WeakMap<HTMLElement, Promise<AnimationItem>>();

const loadEngine = () => import('lottie-web').then(({ default: lottie }) => lottie);

let engine: ReturnType<typeof loadEngine> | undefined;

const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** 静止帧：默认第一帧；data-rest="last" 的动效首帧是空的，要停在结尾 */
const restFrameOf = (host: HTMLElement, animation: AnimationItem) =>
  host.dataset.rest === 'last' ? Math.max(animation.totalFrames - 1, 0) : 0;

/** 播一遍要多久（毫秒），用来给等待它的人兜底；按实例当前的倍速折算 */
function playDurationOf(animation: AnimationItem): number {
  const speed = animation.playSpeed || 1;
  return Math.round((animation.totalFrames / animation.frameRate) * 1000 / speed);
}

/**
 * 等这一遍落地：正常靠 complete 事件；动画压根没跑起来（rAF 被挂起、
 * 系统要求减少动效、页面在后台）时按时长兜底，别让等它的人卡死。
 */
function settled(animation: AnimationItem): Promise<void> {
  const fallback = Math.min(playDurationOf(animation) + 160, 4000);

  return new Promise<void>((resolve) => {
    let done = false;
    const finish = (): void => {
      if (done) return;
      done = true;
      animation.removeEventListener('complete', finish);
      clearTimeout(timer);
      resolve();
    };
    const timer = window.setTimeout(finish, fallback);
    animation.addEventListener('complete', finish);
  });
}

/**
 * 按宿主元素上的 data-* 声明挂载动画（LottieIcon 已写好这些属性）：
 *  data-lottie     JSON 地址
 *  data-playback   once 只播一遍，其余循环
 *  data-autoplay   true 才自动播；系统要求减少动画时一律不自动播
 *  data-rest       first / last，不播放时停在哪一帧
 */
export function mountLottie(host: HTMLElement): Promise<AnimationItem> {
  const cached = instances.get(host);
  if (cached) return cached;

  const mounted = (engine ??= loadEngine()).then((lottie) => {
    const animation = lottie.loadAnimation({
      container: host,
      renderer: 'svg',
      loop: host.dataset.playback !== 'once',
      autoplay: host.dataset.autoplay === 'true' && !prefersReducedMotion(),
      path: host.dataset.lottie ?? '',
      rendererSettings: { preserveAspectRatio: 'xMidYMid meet', progressiveLoad: true },
    });

    /* 倍速是「这个图标自己的节奏」，在标记里声明（data-speed），默认 1 */
    const speed = Number(host.dataset.speed ?? '');
    if (Number.isFinite(speed) && speed > 0 && speed !== 1) animation.setSpeed(speed);

    /* 不自动播时 lottie 只画第一帧；要停在结尾得等它画出 DOM 再跳过去 */
    if (!animation.autoplay && host.dataset.rest === 'last') {
      animation.addEventListener('DOMLoaded', () => {
        animation.goToAndStop(restFrameOf(host, animation), true);
      });
    }

    return animation;
  });

  instances.set(host, mounted);
  return mounted;
}

const animationOf = (host: HTMLElement) => instances.get(host) ?? mountLottie(host);

/**
 * 从头循环播放，用于「打开就一直放着」的动效（如音乐）。
 * `data-start` 指定起播帧：有些素材首帧是空的（音符渐入），从 0 循环等于每圈闪一下。
 */
export async function playLoop(host: HTMLElement): Promise<void> {
  const animation = await animationOf(host);
  const start = Number(host.dataset.start ?? '');
  const from = Number.isFinite(start) && start > 0 ? start : 0;

  /* 已经在正向循环就别再 goToAndPlay —— 音乐状态每 250ms 广播一次进度，
     每次都重置会把动画钉死在第 0 帧。只有暂停过、换过方向才需要重新起播。 */
  if (!animation.isPaused && animation.loop && animation.playDirection === 1) return;

  animation.loop = true;
  animation.setDirection(1);
  animation.goToAndPlay(from, true);
}

/**
 * 完整播一遍就停：正序从头播到尾，倒序从尾倒回开头；兑现时这一遍已经落地。
 *
 * 不传 speed 就沿用图标自己的节奏（data-speed，默认 1 倍）；只有「这一遍要更快」
 * 的场合才传 —— 例如日夜按钮 600ms 的素材要压到 300ms。
 */
export async function playOnce(
  host: HTMLElement,
  direction: PlayDirection = 1,
  speed?: number,
): Promise<void> {
  const animation = await animationOf(host);
  animation.loop = false;
  animation.setDirection(direction);
  if (speed !== undefined && speed > 0 && speed !== animation.playSpeed) {
    animation.setSpeed(speed);
  }
  animation.goToAndPlay(direction === 1 ? 0 : animation.totalFrames - 1, true);
  await settled(animation);
}

/** 暂停在当前帧，下次进视口再接着播 —— 空态插画滚出屏幕时用，别让它空转 */
export async function pauseLottie(host: HTMLElement): Promise<void> {
  const animation = await animationOf(host);
  animation.pause();
}

/** 停止并退回静止帧 —— 停止后要的是「静止的图」，不是停在半路或空图 */
export async function stopLottie(host: HTMLElement): Promise<void> {
  const animation = await animationOf(host);
  animation.loop = false;
  animation.setDirection(1);
  animation.goToAndStop(restFrameOf(host, animation), true);
}
