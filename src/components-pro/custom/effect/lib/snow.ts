import { isEffectActive, watchEffectActivation } from '@/lib/effects';

/**
 * 落雪背景特效：六臂雪片（两条缓存贴图：细晶 / 带分枝）、时间驱动飘落、
 * 视口底部有高度上限的薄积雪。数值与绘制照参考站 snow.js 的魔改版。
 *
 * 只在白天、桌面（宽 > 768）、页面可见、未要求减少动态且特效开启时运行；
 * 关闭时清空雪片与积雪，切夜晚 / 后台 / 窄屏 / 减少动态只暂停不清积雪。
 */

interface Snowflake {
  x: number;
  y: number;
  size: number;
  speed: number;
  phase: number;
  angle: number;
  spin: number;
  opacity: number;
  type: number;
}

const MAX_MOBILE_WIDTH = 768;
const MAX_DPR = 2;

export function initSnowEffect(): void {
  const canvas = document.querySelector<HTMLCanvasElement>('[data-snow-effect]');
  const context = canvas?.getContext('2d') ?? null;
  if (!canvas || !context) return;

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  let width = 0;
  let height = 0;
  let ratio = 1;
  let maxDepth = 0;
  let flakes: Snowflake[] = [];
  let bank: number[] = [];
  let sprites: HTMLCanvasElement[] = [];
  let spriteRatio = 0;
  let groundGradient: CanvasGradient | null = null;
  let running = false;
  let epoch = 0;
  let startRaf = 0;
  let loopRaf = 0;
  let last: number | null = null;

  const allowed = () =>
    isEffectActive('snow') &&
    window.innerWidth > MAX_MOBILE_WIDTH &&
    !reducedMotion.matches &&
    !document.hidden;

  const stop = () => {
    epoch += 1;
    running = false;
    last = null;
    if (startRaf) cancelAnimationFrame(startRaf);
    startRaf = 0;
    if (loopRaf) cancelAnimationFrame(loopRaf);
    loopRaf = 0;
    canvas.removeAttribute('data-running');
  };

  const clear = () => {
    stop();
    flakes = [];
    bank = [];
    if (width > 0 && height > 0) context.clearRect(0, 0, width, height);
  };

  const measure = () => {
    const nextWidth = Math.max(1, window.innerWidth);
    const nextHeight = Math.max(1, window.innerHeight);
    const nextRatio = Math.min(MAX_DPR, Math.max(1, window.devicePixelRatio || 1));
    if (nextWidth === width && nextHeight === height && nextRatio === ratio) return;

    const oldBank = bank;
    const oldWidth = width;
    const oldHeight = height;
    width = nextWidth;
    height = nextHeight;
    ratio = nextRatio;
    maxDepth = Math.min(30, Math.max(14, height * 0.035));

    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);

    /* 积雪高度图按列重建：旧的按比例采样，窗口缩放不把已积的雪抹掉 */
    const columns = Math.ceil(width / 16) + 1;
    bank = Array.from({ length: columns }, (_, index) => {
      const oldIndex =
        oldBank.length > 1 ? Math.round((index * (oldBank.length - 1)) / columns) : 0;
      return Math.min(maxDepth, oldBank[oldIndex] ?? 0);
    });

    for (const flake of flakes) {
      flake.x = oldWidth > 0 ? (flake.x * width) / oldWidth : flake.x;
      flake.y = oldHeight > 0 ? (flake.y * height) / oldHeight : flake.y;
    }

    groundGradient = context.createLinearGradient(0, height - maxDepth, 0, height);
    groundGradient.addColorStop(0, 'rgba(255,255,255,.96)');
    groundGradient.addColorStop(1, 'rgba(220,233,243,.97)');
  };

  const createSprites = () => {
    if (sprites.length > 0 && spriteRatio === ratio) return;
    sprites = [];
    spriteRatio = ratio;

    for (let type = 0; type < 2; type++) {
      const sprite = document.createElement('canvas');
      sprite.width = 40 * ratio;
      sprite.height = 40 * ratio;
      const spriteContext = sprite.getContext('2d');
      if (!spriteContext) continue;

      spriteContext.scale(ratio, ratio);
      spriteContext.translate(20, 20);
      spriteContext.strokeStyle = 'rgba(255,255,255,.96)';
      spriteContext.lineWidth = type ? 1.8 : 2.2;
      spriteContext.lineCap = 'round';
      spriteContext.beginPath();

      for (let arm = 0; arm < 6; arm++) {
        const angle = (arm * Math.PI) / 3;
        const x = Math.cos(angle);
        const y = Math.sin(angle);
        spriteContext.moveTo(0, 0);
        spriteContext.lineTo(x * 14, y * 14);

        if (type) {
          for (let branch = -1; branch <= 1; branch += 2) {
            const bx = Math.cos(angle + (branch * Math.PI) / 3);
            const by = Math.sin(angle + (branch * Math.PI) / 3);
            spriteContext.moveTo(x * 8, y * 8);
            spriteContext.lineTo(x * 8 - bx * 5, y * 8 - by * 5);
          }
        }
      }

      spriteContext.stroke();
      sprites.push(sprite);
    }
  };

  const createFlake = (y: number): Snowflake => {
    const size = 1.8 + Math.random() * 4.8;
    return {
      x: Math.random() * width,
      y,
      size,
      speed: 16 + size * 5,
      phase: Math.random() * Math.PI * 2,
      angle: Math.random() * Math.PI * 2,
      spin: (Math.random() - 0.5) * 0.45,
      opacity: 0.35 + size * 0.085,
      type: size >= 3.8 ? 1 : 0,
    };
  };

  const seed = () => {
    const count = Math.max(48, Math.min(96, Math.round(width / 16)));
    if (flakes.length > count) flakes.length = count;
    while (flakes.length < count) flakes.push(createFlake(Math.random() * height - 8));
  };

  const depthAt = (x: number): number => {
    if (bank.length === 0) return 0;
    const index = Math.max(0, Math.min(bank.length - 1, (x / width) * (bank.length - 1)));
    const base = Math.floor(index);
    const next = Math.min(base + 1, bank.length - 1);
    return (bank[base] ?? 0) * (1 - index + base) + (bank[next] ?? 0) * (index - base);
  };

  const deposit = (x: number, size: number) => {
    if (bank.length === 0) return;
    const center = Math.max(
      0,
      Math.min(bank.length - 1, Math.round((x / width) * (bank.length - 1))),
    );
    for (let offset = -3; offset <= 3; offset++) {
      const index = center + offset;
      if (index < 0 || index >= bank.length) continue;
      const amount = (0.9 + size * 0.16) * Math.exp((-offset * offset) / 3);
      bank[index] = Math.min(maxDepth, (bank[index] ?? 0) + amount);
    }
  };

  const drawBank = () => {
    if (!bank.some((depth) => depth > 0)) return;
    context.globalAlpha = 1;
    context.fillStyle = groundGradient ?? '#fff';
    context.beginPath();
    context.moveTo(0, height);
    context.lineTo(0, height - (bank[0] ?? 0));
    for (let i = 1; i < bank.length; i++) {
      const x = (i * width) / (bank.length - 1);
      const y = height - (bank[i] ?? 0);
      const previousX = ((i - 1) * width) / (bank.length - 1);
      const previousY = height - (bank[i - 1] ?? 0);
      context.quadraticCurveTo(previousX, previousY, (previousX + x) / 2, (previousY + y) / 2);
    }
    context.lineTo(width, height - (bank[bank.length - 1] ?? 0));
    context.lineTo(width, height);
    context.closePath();
    context.fill();
  };

  const schedule = () => {
    const ticket = epoch;
    loopRaf = requestAnimationFrame((time) => {
      loopRaf = 0;
      if (ticket !== epoch) return;
      frame(time);
    });
  };

  const frame = (time: number) => {
    if (!running) return;

    const dt = last === null ? 0 : Math.max(0, Math.min(0.05, (time - last) / 1000));
    last = time;
    context.clearRect(0, 0, width, height);

    for (let i = 0; i < flakes.length; i++) {
      const flake = flakes[i]!;
      flake.phase += dt * 0.8;
      flake.angle += flake.spin * dt;
      flake.x += (6 + Math.sin(flake.phase) * 10) * dt;
      flake.y += flake.speed * dt;

      if (flake.x < -flake.size) flake.x = width + flake.size;
      if (flake.x > width + flake.size) flake.x = -flake.size;

      if (flake.y + flake.size >= height - depthAt(flake.x)) {
        deposit(flake.x, flake.size);
        flakes[i] = createFlake(-8 - Math.random() * 40);
        continue;
      }

      const sprite = sprites[flake.type];
      if (!sprite) continue;
      context.save();
      context.translate(flake.x, flake.y);
      context.rotate(flake.angle);
      context.globalAlpha = flake.opacity;
      context.drawImage(sprite, -flake.size, -flake.size, flake.size * 2, flake.size * 2);
      context.restore();
    }

    drawBank();
    schedule();
  };

  const begin = () => {
    if (running) return;
    measure();
    createSprites();
    seed();
    running = true;
    last = null;
    canvas.setAttribute('data-running', '');
    schedule();
  };

  const sync = () => {
    if (!isEffectActive('snow')) {
      clear();
      return;
    }
    if (!allowed()) {
      stop();
      return;
    }
    if (running || startRaf) return;

    /* 延后一帧再建画布 / 造雪片：明暗切换的 View Transition 回调里只做纯状态判断 */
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
    if (!running) return;
    measure();
    createSprites();
    seed();
  });

  sync();
}
