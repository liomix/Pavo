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

/** 播一遍要多久（毫秒），用来给等待它的人兜底 */
function playDurationOf(animation: AnimationItem, speed: number): number {
  return Math.round(((animation.totalFrames / animation.frameRate) * 1000) / speed);
}

/**
 * 等这一遍落地：正常靠 complete 事件；动画压根没跑起来（rAF 被挂起、
 * 系统要求减少动效、页面在后台）时按时长兜底，别让等它的人卡死。
 */
function settled(animation: AnimationItem, speed: number): Promise<void> {
  const fallback = Math.min(playDurationOf(animation, speed) + 160, 4000);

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

/** 从头循环播放，用于「打开就一直放着」的动效（如音乐） */
export async function playLoop(host: HTMLElement): Promise<void> {
  const animation = await animationOf(host);
  animation.loop = true;
  animation.setDirection(1);
  animation.goToAndPlay(0, true);
}

/**
 * 完整播一遍就停：正序从头播到尾，倒序从尾倒回开头；兑现时这一遍已经落地。
 * speed 是倍速（2 = 两倍速），用完会留在实例上 —— 这个按钮本来就一直是这个节奏。
 */
export async function playOnce(
  host: HTMLElement,
  direction: PlayDirection = 1,
  speed = 1,
): Promise<void> {
  const animation = await animationOf(host);
  animation.loop = false;
  animation.setDirection(direction);
  animation.setSpeed(speed);
  animation.goToAndPlay(direction === 1 ? 0 : animation.totalFrames - 1, true);
  await settled(animation, speed);
}

/** 停止并退回静止帧 —— 停止后要的是「静止的图」，不是停在半路或空图 */
export async function stopLottie(host: HTMLElement): Promise<void> {
  const animation = await animationOf(host);
  animation.loop = false;
  animation.setDirection(1);
  animation.goToAndStop(restFrameOf(host, animation), true);
}
