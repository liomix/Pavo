import { isEffectActive, watchEffectActivation } from '@/lib/effects';

/**
 * 星空背景特效：夜空里三类光点——普通星、巨星光晕、带尾迹的流星。
 * 数值、颜色、30fps 节奏照参考站 effects.js 的 dark()，统一接本站的特效开关：
 * 只在夜晚、桌面（宽 > 768）、页面可见、未要求减少动态且特效开启时运行。
 *
 * 调度不用每帧 rAF 空转：画一帧 → setTimeout(33ms) → rAF 对齐下一帧，
 * 144Hz 屏也只按 30fps 出帧；不满足条件就彻底停表、清空循环。
 */

const MAX_MOBILE_WIDTH = 768;
const MAX_DPR = 2;
/** 30fps：参考站为降主线程唤醒把星空限在 30 帧 */
const FRAME_INTERVAL = 1000 / 30;
const GIANT_COLOR = '180,184,240';
const STAR_COLOR = '226,225,142';
const COMET_COLOR = '226,225,224';

export function initStarEffect(): void {
  const canvas = document.querySelector<HTMLCanvasElement>('[data-star-effect]');
  const rawContext = canvas?.getContext('2d') ?? null;
  if (!canvas || !rawContext) return;
  const context: CanvasRenderingContext2D = rawContext;

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  let width = 0;
  let height = 0;
  let ratio = 1;
  let stars: Star[] = [];
  let initialized = false;
  let cometsAllowed = false;
  let running = false;
  let startRaf = 0;
  let loopRaf = 0;
  let timer = 0;

  const randomRange = (min: number, max: number) => Math.random() * (max - min) + min;
  const chance = (weight: number) => Math.floor(1000 * Math.random()) + 1 < 10 * weight;

  class Star {
    giant = false;
    comet = false;
    x = 0;
    y = 0;
    r = 0;
    dx = 0;
    dy = 0;
    fadingOut: boolean | null = null;
    fadingIn = true;
    opacity = 0;
    opacityThreshold = 0;
    fadeStep = 0;

    reset(): void {
      this.giant = chance(3);
      this.comet = !this.giant && cometsAllowed && chance(10);
      const boost = this.comet ? 1 : 0;
      this.x = randomRange(0, width - 10);
      this.y = randomRange(0, height);
      this.r = randomRange(1.1, 2.6);
      this.dx = randomRange(0.05, 0.3) + boost * 0.05 * randomRange(50, 120) + 0.1;
      this.dy = -randomRange(0.05, 0.3) - boost * 0.05 * randomRange(50, 120);
      this.fadingOut = null;
      this.fadingIn = true;
      this.opacity = 0;
      this.opacityThreshold = randomRange(0.2, 1 - 0.4 * boost);
      this.fadeStep = randomRange(0.0005, 0.002) + 0.001 * boost;
    }

    update(): void {
      this.x += this.dx;
      this.y += this.dy;

      if (this.fadingOut === false) this.reset();
      if (this.x > width - width / 4 || this.y < 0) this.fadingOut = true;

      if (this.fadingIn) {
        this.fadingIn = !(this.opacity > this.opacityThreshold);
        this.opacity += this.fadeStep;
      }

      if (this.fadingOut) {
        this.fadingOut = !(this.opacity < 0);
        this.opacity -= this.fadeStep / 2;
        if (this.x > width || this.y < 0) {
          this.fadingOut = false;
          this.reset();
        }
      }
    }

    draw(): void {
      if (this.giant) {
        context.beginPath();
        context.fillStyle = `rgba(${GIANT_COLOR},${this.opacity})`;
        context.arc(this.x, this.y, 2, 0, Math.PI * 2, false);
        context.closePath();
        context.fill();
        return;
      }

      if (this.comet) {
        context.beginPath();
        context.fillStyle = `rgba(${COMET_COLOR},${this.opacity})`;
        context.arc(this.x, this.y, 1.5, 0, Math.PI * 2, false);
        context.closePath();
        context.fill();

        for (let step = 0; step < 30; step++) {
          const alpha = this.opacity - (this.opacity / 20) * step;
          if (alpha <= 0) break;
          context.fillStyle = `rgba(${COMET_COLOR},${alpha})`;
          context.fillRect(
            this.x - (this.dx / 4) * step,
            this.y - (this.dy / 4) * step - 2,
            2,
            2,
          );
        }
        return;
      }

      context.fillStyle = `rgba(${STAR_COLOR},${this.opacity})`;
      context.fillRect(this.x, this.y, this.r, this.r);
    }
  }

  const resizeCanvas = () => {
    width = Math.max(1, window.innerWidth);
    height = Math.max(1, window.innerHeight);
    ratio = Math.min(MAX_DPR, Math.max(1, window.devicePixelRatio || 1));
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
  };

  const ensureCanvas = () => {
    const nextWidth = Math.max(1, window.innerWidth);
    const nextHeight = Math.max(1, window.innerHeight);
    const nextRatio = Math.min(MAX_DPR, Math.max(1, window.devicePixelRatio || 1));
    if (nextWidth === width && nextHeight === height && nextRatio === ratio) return;
    resizeCanvas();
  };

  const initStars = () => {
    if (initialized) return;
    initialized = true;
    resizeCanvas();
    const count = Math.ceil(width * 0.216);
    stars = Array.from({ length: count }, () => new Star());
    for (const star of stars) star.reset();
    /* 参考站冷启动前 50ms 不生成流星，避免首屏一上来就拖尾 */
    window.setTimeout(() => {
      cometsAllowed = true;
    }, 50);
  };

  const allowed = () =>
    isEffectActive('star') &&
    window.innerWidth > MAX_MOBILE_WIDTH &&
    !reducedMotion.matches &&
    !document.hidden;

  const stop = () => {
    running = false;
    if (startRaf) cancelAnimationFrame(startRaf);
    startRaf = 0;
    if (loopRaf) cancelAnimationFrame(loopRaf);
    loopRaf = 0;
    if (timer) window.clearTimeout(timer);
    timer = 0;
    canvas.removeAttribute('data-running');
    if (width > 0 && height > 0) context.clearRect(0, 0, width, height);
  };

  const drawFrame = () => {
    context.clearRect(0, 0, width, height);
    for (const star of stars) {
      star.update();
      star.draw();
    }
  };

  const tick = () => {
    loopRaf = 0;
    if (!running) return;
    drawFrame();
    timer = window.setTimeout(() => {
      timer = 0;
      if (!running) return;
      loopRaf = requestAnimationFrame(tick);
    }, FRAME_INTERVAL);
  };

  const begin = () => {
    if (running) return;
    if (!initialized) initStars();
    else ensureCanvas();
    running = true;
    canvas.setAttribute('data-running', '');
    loopRaf = requestAnimationFrame(tick);
  };

  const sync = () => {
    if (!allowed()) {
      stop();
      return;
    }
    if (running || startRaf) return;

    /* 延后一帧再建画布 / 生成星星：不在明暗切换的快照回调里做重活 */
    startRaf = requestAnimationFrame(() => {
      startRaf = 0;
      if (!running && allowed()) begin();
    });
  };

  watchEffectActivation(sync);
  reducedMotion.addEventListener('change', sync);
  document.addEventListener('visibilitychange', sync);
  window.addEventListener('resize', () => {
    sync();
    if (running) ensureCanvas();
  });

  sync();
}
