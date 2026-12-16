/**
 * 奶蛙桌宠控制器：DOM、素材、声音、手势、右键菜单与持久化。
 *
 * 运动学在 motion.ts（纯数学），局部变形在 warp.ts（纯像素），素材加载在 assets.ts；
 * 这里只做编排：和参考项目 Naiwa.cs 的 PetWindow 一一对应，只是把 Win32 分层窗口
 * 换成「fixed 定位 + canvas + 全局指针事件 + 透明像素命中测试」。
 */
import type { PetAssets } from './assets';
import { PET_META, PET_URLS, loadCoreAssets, preloadLaughFrames } from './assets';
import { NaiwaMotion, WAKE_DURATION } from './motion';
import { LaughSound } from './sound';
import { summonNaiShi } from '@/components-pro/custom/effect/lib/naishi';
import { warpBelly } from './warp';

const { width: W, height: H, fps: FPS } = PET_META;
const LAUGH_COUNT = PET_META.frames;
const LAUGH_DURATION = LAUGH_COUNT / FPS;
const BLINK_DURATION = PET_META.blinkFrames / PET_META.blinkFps;
const BLINK_FPS = PET_META.blinkFps;

const STORAGE_KEY = 'pavo:naiwa-pet';
const SCALE_OPTIONS = [65, 85, 110] as const;
/**
 * 三档基准沿用参考项目的 65 / 85 / 110；
 * 按目标截图实测（左 99×195 / 右 147×293，宽高比平均 ≈ 0.67）整体等比缩小。
 */
const SIZE_FACTOR = 0.67;
const effectiveScale = (scale: number) => scale * SIZE_FACTOR;
const HOME_RIGHT = 72;
const ALPHA_HIT = 24;
const DRAG_THRESHOLD = 5;
const DOUBLE_CLICK_MS = 500;
const DOUBLE_CLICK_SLOP = 6;

interface Settings {
  version: number;
  scale: number;
  x: number | null;
  y: number | null;
}

/** v2：默认大小统一切到标准档；旧版本存过的档位忽略一次，位置保留 */
const SETTINGS_VERSION = 2;
const DEFAULT_SCALE = 85;
const DEFAULT_SETTINGS: Settings = {
  version: SETTINGS_VERSION,
  scale: DEFAULT_SCALE,
  x: null,
  y: null,
};
const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, value));
const isLoaded = (image: HTMLImageElement | null | undefined): image is HTMLImageElement =>
  !!image && image.complete && image.naturalWidth > 0;

function readSettings(): Settings {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as Partial<Settings> | null;
    if (!raw || typeof raw !== 'object') return { ...DEFAULT_SETTINGS };
    const scale = Number(raw.scale);
    const keepScale =
      raw.version === SETTINGS_VERSION &&
      SCALE_OPTIONS.includes(scale as (typeof SCALE_OPTIONS)[number]);
    return {
      version: SETTINGS_VERSION,
      scale: keepScale ? scale : DEFAULT_SCALE,
      x: typeof raw.x === 'number' && Number.isFinite(raw.x) ? raw.x : null,
      y: typeof raw.y === 'number' && Number.isFinite(raw.y) ? raw.y : null,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

function writeSettings(settings: Settings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    /* 隐私模式下写不进去就算了，本次会话照样生效 */
  }
}

interface GestureState {
  pressed: boolean;
  dragged: boolean;
  pointerId: number;
  originX: number;
  originY: number;
  windowX: number;
  windowY: number;
}

export function initNaiwaPet(): void {
  const root = document.querySelector<HTMLElement>('[data-naiwa-pet]');
  if (!root || root.dataset.naiwaInit !== undefined) return;
  root.dataset.naiwaInit = '';

  const stage = root.querySelector<HTMLCanvasElement>('[data-naiwa-stage]');
  const menu = root.querySelector<HTMLElement>('[data-naiwa-menu]');
  const context = stage?.getContext('2d');
  if (!stage || !menu || !context) return;

  const motion = new NaiwaMotion();
  const settings = readSettings();
  let assets: PetAssets | null = null;
  let sound: LaughSound | null = null;
  let idleMask: Uint8ClampedArray | null = null;

  /* 离屏画布：命中测试、取像素、鼓肚子变形的源都共用这一张 */
  const scratch = document.createElement('canvas');
  scratch.width = W;
  scratch.height = H;
  const scratchContext = scratch.getContext('2d', { willReadFrequently: true });
  const pixelCache = new WeakMap<HTMLImageElement, ImageData>();
  const alphaCache = new WeakMap<HTMLImageElement, Uint8ClampedArray>();

  let timeOrigin = performance.now();
  const nowSeconds = () => (performance.now() - timeOrigin) / 1000;

  // ── 位置与大小 ──────────────────────────────────────────
  /* 与参考项目 SizeFor 一致：宽高取整数（288×scale/100、368×scale/100 截断小数） */
  const sizeOf = (scale: number) => {
    const percent = effectiveScale(scale);
    return {
      w: Math.floor((W * percent) / 100),
      h: Math.floor((H * percent) / 100),
    };
  };

  let pos = { x: 0, y: 0 };
  /**
   * 根节点盒子的版本号：只有位置 / 尺寸 / 视口变了才作废。
   * 命中测试每帧都要用 rect，但顶栏动画、主题切换这类整页样式失效时，
   * 每帧 getBoundingClientRect 都会逼出一次同步布局（日夜切换里实测 60ms+ 的卡顿源）。
   * 指针不动、盒子没变时结果也不变，直接复用缓存的 rect 与命中结果。
   */
  let layoutVersion = 0;
  let cachedRect: DOMRect | null = null;
  let cachedRectVersion = -1;
  const layoutRect = (): DOMRect => {
    if (!cachedRect || cachedRectVersion !== layoutVersion) {
      cachedRect = root.getBoundingClientRect();
      cachedRectVersion = layoutVersion;
    }
    return cachedRect;
  };

  const paintPosition = (x: number, y: number) => {
    pos = { x, y };
    /* 保留小数像素：拖动跟手更平滑，不会每 0.5px 跳一格产生细微抖动 */
    root.style.left = `${x.toFixed(2)}px`;
    root.style.top = `${y.toFixed(2)}px`;
    root.style.right = 'auto';
    root.style.bottom = 'auto';
    layoutVersion += 1;
  };

  const clampPosition = (x: number, y: number) => {
    const { w, h } = sizeOf(settings.scale);
    /* 和桌宠一样允许底部探出一点点（12 × 实际缩放比例的透明留白） */
    const allowance = (12 * effectiveScale(settings.scale)) / 100;
    return {
      x: clamp(x, 0, Math.max(0, window.innerWidth - w)),
      y: clamp(y, 0, Math.max(0, window.innerHeight - h + allowance)),
    };
  };

  const place = (x: number, y: number) => {
    const next = clampPosition(x, y);
    paintPosition(next.x, next.y);
  };

  const resetHome = () => {
    const { w, h } = sizeOf(settings.scale);
    const allowance = (12 * effectiveScale(settings.scale)) / 100;
    place(window.innerWidth - w - HOME_RIGHT, window.innerHeight - h + allowance);
  };

  const applyScale = () => {
    const { w, h } = sizeOf(settings.scale);
    root.style.setProperty('--naiwa-scale', String(effectiveScale(settings.scale) / 100));
    root.style.width = `${w}px`;
    root.style.height = `${h}px`;
    layoutVersion += 1;
  };

  const setScale = (scale: number) => {
    const previous = sizeOf(settings.scale);
    const centerX = pos.x + previous.w / 2;
    const bottom = pos.y + previous.h;
    settings.scale = scale;
    applyScale();
    const next = sizeOf(scale);
    place(centerX - next.w / 2, bottom - next.h);
    writeSettings(settings);
    updateMenu();
    render(true);
  };

  // ── 素材取用 ────────────────────────────────────────────
  const eyeFrame = (look: number): HTMLImageElement => {
    if (!assets) throw new Error('奶蛙素材尚未就绪');
    const list = assets.eyes;
    if (list.length === 0) return assets.idle;
    const index = Math.round(look * (list.length - 1));
    return list[clamp(index, 0, list.length - 1)] ?? assets.idle;
  };

  const blinkFrame = (look: number, frame: number): HTMLImageElement | null => {
    const bank = assets?.blink[look > 0.5 ? 1 : 0] ?? [];
    if (bank.length === 0) return null;
    return bank[clamp(frame, 0, bank.length - 1)] ?? null;
  };

  /** 缺帧时退回最近一张已加载帧，再不行退回上一帧；预热期间不白屏 */
  const laughFrame = (index: number): HTMLImageElement => {
    if (!assets) throw new Error('奶蛙素材尚未就绪');
    const list = assets.laugh;
    if (list.length === 0) return assets.idle;
    const target = clamp(index, 0, list.length - 1);
    for (let i = target; i >= 0; i -= 1) {
      if (isLoaded(list[i])) return list[i]!;
    }
    for (let i = target + 1; i < list.length; i += 1) {
      if (isLoaded(list[i])) return list[i]!;
    }
    return assets.idle;
  };

  const alphaOf = (image: HTMLImageElement): Uint8ClampedArray | null => {
    if (!scratchContext) return null;
    const cached = alphaCache.get(image);
    if (cached) return cached;
    scratchContext.clearRect(0, 0, W, H);
    scratchContext.drawImage(image, 0, 0, W, H);
    const data = scratchContext.getImageData(0, 0, W, H).data;
    alphaCache.set(image, data);
    return data;
  };

  const pixelsOf = (image: HTMLImageElement): ImageData | null => {
    if (!scratchContext) return null;
    const cached = pixelCache.get(image);
    if (cached) return cached;
    scratchContext.clearRect(0, 0, W, H);
    scratchContext.drawImage(image, 0, 0, W, H);
    const data = scratchContext.getImageData(0, 0, W, H);
    pixelCache.set(image, data);
    return data;
  };

  // ── 绘制 ────────────────────────────────────────────────
  const ctx = context;
  let lastKey = '';

  const drawImageAlpha = (image: HTMLImageElement | null | undefined, alpha = 1) => {
    if (!isLoaded(image) || alpha <= 0) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.drawImage(image, 0, 0, W, H);
    ctx.restore();
  };

  const applyStageTransform = () => {
    if (!motion.moving) {
      stage.style.transform = '';
      stage.style.transformOrigin = '';
      return;
    }

    const squash = motion.squash;
    const scaleX = motion.landing ? 1 + squash : 1.008;
    const scaleY = motion.landing ? 1 - squash : 1.018;
    const lift = motion.landing ? 0 : -(2 * effectiveScale(settings.scale)) / 100;

    /* 拖动期间只做轻微的抬起放大，不再做任何旋转 / 摆头，位置严格 1:1 跟手 */
    stage.style.transformOrigin = `50% ${motion.landing ? 95.65 : 56}%`;
    stage.style.transform = `translateY(${lift}px) scale(${scaleX}, ${scaleY})`;
  };

  const visualKey = () => {
    const m = motion;
    let key = m.playing
      ? `L${Math.floor(m.elapsed * FPS)}`
      : m.blinking
        ? `B${m.look > 0.5 ? 1 : 0}/${Math.floor((m.clock - m.blinkStart) * BLINK_FPS)}`
        : `E${Math.round(m.look * (PET_META.eyeFrames - 1))}`;
    if (m.poking || m.moving || m.waking) key += `/M${Math.floor(m.clock * 60)}`;
    return key;
  };

  const render = (force = false) => {
    if (!assets) return;
    const m = motion;
    const perFrame = m.poking || m.moving || m.waking;
    const key = visualKey();
    if (!force && !perFrame && key === lastKey) return;
    lastKey = key;

    ctx.clearRect(0, 0, W, H);

    if (m.waking) {
      const t = clamp((m.clock - m.wakeStart) / WAKE_DURATION, 0, 1);
      drawImageAlpha(laughFrame(LAUGH_COUNT - 1), 1 - t);
      drawImageAlpha(eyeFrame(m.look), t);
    } else if (!m.playing) {
      const base = m.blinking
        ? (blinkFrame(m.look, Math.floor((m.clock - m.blinkStart) * BLINK_FPS)) ?? eyeFrame(m.look))
        : eyeFrame(m.look);

      if (m.poking) {
        const source = pixelsOf(base);
        if (source) ctx.putImageData(warpBelly(source, m.pokeX, m.pokeY, m.pokeAmount), 0, 0);
        else drawImageAlpha(base, 1);
      } else {
        drawImageAlpha(base, 1);
      }
    } else if (m.elapsed < 0.1) {
      drawImageAlpha(eyeFrame(m.look), 1);
      drawImageAlpha(laughFrame(Math.floor(m.elapsed * FPS)), m.elapsed / 0.1);
    } else {
      drawImageAlpha(laughFrame(Math.floor(m.elapsed * FPS)), 1);
    }

    applyStageTransform();
  };

  // ── 命中测试：只让不透明像素接收点击，透明边角放行给页面 ──
  const hitTest = (clientX: number, clientY: number): boolean => {
    const rect = layoutRect();
    if (rect.width <= 0 || rect.height <= 0) return false;
    const x = ((clientX - rect.left) / rect.width) * W;
    const y = ((clientY - rect.top) / rect.height) * H;
    if (x < 0 || x >= W || y < 0 || y >= H) return false;

    if (!idleMask) return false;
    return idleMask[(Math.floor(y) * W + Math.floor(x)) * 4 + 3]! > ALPHA_HIT;
  };

  // ── 声音：Web Audio，一次大笑一个 BufferSource ───────────
  const playSound = () => {
    sound?.play();
  };

  const stopSound = () => {
    sound?.stop();
  };

  // ── 动作入口 ────────────────────────────────────────────
  const laugh = (now: number) => {
    warmLaugh();
    if (!motion.laugh(now)) return;
    /* 原版笑声固定跟随大笑播放，不提供开关 */
    playSound();
    render(true);
  };

  const stopLaugh = () => {
    motion.stop();
    stopSound();
    render(true);
  };

  // ── 右键菜单 ────────────────────────────────────────────
  const submenu = menu.querySelector<HTMLElement>('[data-naiwa-submenu]');
  const submenuTrigger = menu.querySelector<HTMLButtonElement>('[data-naiwa-submenu-trigger]');
  const submenuPanel = menu.querySelector<HTMLElement>('[data-naiwa-submenu-panel]');

  const closeSubmenu = () => {
    if (!submenuPanel || submenuPanel.hidden) return;
    submenuPanel.hidden = true;
    submenuTrigger?.setAttribute('aria-expanded', 'false');
  };

  const positionSubmenu = () => {
    if (!submenuPanel || !submenuTrigger || !submenu || submenuPanel.hidden) return;

    /* 先把翻转 / 偏移复位再量：子菜单位置跟着父菜单的相对布局走，只处理视口边界 */
    delete submenu.dataset.flip;
    submenuPanel.style.removeProperty('--submenu-shift-x');
    submenuPanel.style.removeProperty('--submenu-shift-y');

    let rect = submenuPanel.getBoundingClientRect();
    if (rect.right > window.innerWidth - 8) {
      submenu.dataset.flip = 'left';
      rect = submenuPanel.getBoundingClientRect();
    }

    let dx = 0;
    let dy = 0;
    if (rect.left < 8) dx = 8 - rect.left;
    else if (rect.right > window.innerWidth - 8) dx = window.innerWidth - 8 - rect.right;
    if (rect.top < 8) dy = 8 - rect.top;
    else if (rect.bottom > window.innerHeight - 8) dy = window.innerHeight - 8 - rect.bottom;

    if (dx) submenuPanel.style.setProperty('--submenu-shift-x', `${Math.round(dx)}px`);
    if (dy) submenuPanel.style.setProperty('--submenu-shift-y', `${Math.round(dy)}px`);
  };

  const openSubmenu = () => {
    if (!submenuPanel || !submenuTrigger || menu.hidden) return;
    submenuPanel.hidden = false;
    submenuTrigger.setAttribute('aria-expanded', 'true');
    positionSubmenu();
  };

  const hideMenu = () => {
    closeSubmenu();
    if (!menu.hidden) menu.hidden = true;
  };

  /* 大笑 88 帧约 4.4MB：首屏只预取前 3 帧，悬停 / 点击后再补齐，别让每个页面都吞完 */
  let laughWarm = false;
  const warmLaugh = () => {
    if (laughWarm || !assets) return;
    laughWarm = true;
    preloadLaughFrames(assets);
  };

  const updateMenu = () => {
    menu.querySelectorAll<HTMLElement>('[data-naiwa-check]').forEach((mark) => {
      const selected = Number(mark.dataset.naiwaCheck) === settings.scale;
      mark.textContent = selected ? '✓' : ' ';
      mark
        .closest<HTMLElement>('[data-naiwa-action]')
        ?.setAttribute('aria-checked', String(selected));
    });
  };

  const openMenu = (clientX: number, clientY: number) => {
    closeSubmenu();
    updateMenu();
    menu.hidden = false;
    const rect = menu.getBoundingClientRect();
    const x = clamp(clientX, 8, Math.max(8, window.innerWidth - rect.width - 8));
    const y = clamp(clientY, 8, Math.max(8, window.innerHeight - rect.height - 8));
    menu.style.left = `${Math.round(x)}px`;
    menu.style.top = `${Math.round(y)}px`;
  };

  if (submenu && submenuTrigger && submenuPanel) {
    /* 悬停 / 点击「大小」展开子菜单；指针移到父菜单其它项时收起 */
    submenuTrigger.addEventListener('pointerenter', openSubmenu);
    submenuTrigger.addEventListener('click', () => {
      if (submenuPanel.hidden) openSubmenu();
      else closeSubmenu();
    });
    submenu.addEventListener('pointerleave', (event) => {
      const next = event.relatedTarget as Node | null;
      if (!next || !submenu.contains(next)) closeSubmenu();
    });
    menu.addEventListener('pointerover', (event) => {
      const target = event.target as Element | null;
      if (!target?.closest('[data-naiwa-submenu]')) closeSubmenu();
    });
  }

  menu.addEventListener('click', (event) => {
    const target = (event.target as Element | null)?.closest<HTMLButtonElement>(
      '[data-naiwa-action]',
    );
    if (!target || target.disabled) return;

    const action = target.dataset.naiwaAction;
    if (action === 'laugh') {
      hideMenu();
      laugh(nowSeconds());
    } else if (action === 'size') {
      const scale = Number(target.dataset.size);
      if (SCALE_OPTIONS.includes(scale as (typeof SCALE_OPTIONS)[number])) {
        hideMenu();
        setScale(scale);
      }
    } else if (action === 'summon') {
      hideMenu();
      summonNaiShi();
    }
  });

  // ── 指针手势 ────────────────────────────────────────────
  const pointer = { x: -10000, y: -10000 };
  let gesture: GestureState = {
    pressed: false,
    dragged: false,
    pointerId: -1,
    originX: 0,
    originY: 0,
    windowX: 0,
    windowY: 0,
  };
  let lastClickTime = -100;
  let lastClickPoint = { x: 0, y: 0 };

  const cancelGesture = () => {
    gesture.pressed = false;
    gesture.dragged = false;
  };

  window.addEventListener(
    'pointerdown',
    (event) => {
      if (!menu.hidden && menu.contains(event.target as Node)) return;
      if (!menu.hidden) hideMenu();

      if (event.button !== 0 || !event.isPrimary) return;
      if (!hitTest(event.clientX, event.clientY)) return;

      /* 桌宠压在页面上：命中它时截住事件，底下链接 / 卡片不跟着被点 */
      event.preventDefault();
      event.stopPropagation();
      sound?.unlock();
      warmLaugh();

      gesture = {
        pressed: true,
        dragged: false,
        pointerId: event.pointerId,
        originX: event.clientX,
        originY: event.clientY,
        windowX: pos.x,
        windowY: pos.y,
      };
    },
    { capture: true },
  );

  window.addEventListener(
    'pointermove',
    (event) => {
      pointer.x = event.clientX;
      pointer.y = event.clientY;
      if (!gesture.pressed || event.pointerId !== gesture.pointerId) return;

      const dx = event.clientX - gesture.originX;
      const dy = event.clientY - gesture.originY;
      if (!gesture.dragged && (Math.abs(dx) > DRAG_THRESHOLD || Math.abs(dy) > DRAG_THRESHOLD)) {
        gesture.dragged = true;
      }
      if (!gesture.dragged) return;

      if (!motion.holding) {
        motion.beginDrag(nowSeconds());
        stopSound();
      }

      paintPosition(
        gesture.windowX + (event.clientX - gesture.originX),
        gesture.windowY + (event.clientY - gesture.originY),
      );
    },
    { passive: true },
  );

  window.addEventListener(
    'pointerup',
    (event) => {
      if (event.button !== 0 || !gesture.pressed || event.pointerId !== gesture.pointerId) return;

      event.preventDefault();
      event.stopPropagation();

      const moved = gesture.dragged;
      cancelGesture();
      const now = nowSeconds();

      if (moved) {
        motion.endDrag(now);
        lastClickTime = -100;
        place(pos.x, pos.y);
        writeSettings(settings);
        render(true);
        return;
      }

      const twice =
        (now - lastClickTime) * 1000 <= DOUBLE_CLICK_MS &&
        Math.abs(event.clientX - lastClickPoint.x) <= DOUBLE_CLICK_SLOP &&
        Math.abs(event.clientY - lastClickPoint.y) <= DOUBLE_CLICK_SLOP;

      lastClickTime = twice ? -100 : now;
      lastClickPoint = { x: event.clientX, y: event.clientY };

      if (twice) {
        laugh(now);
        return;
      }

      const rect = root.getBoundingClientRect();
      const x = ((event.clientX - rect.left) / rect.width) * W;
      const y = ((event.clientY - rect.top) / rect.height) * H;
      if (motion.poke(now, x, y)) render(true);
    },
    { capture: true },
  );

  window.addEventListener(
    'pointercancel',
    (event) => {
      if (!gesture.pressed || event.pointerId !== gesture.pointerId) return;
      if (motion.holding || gesture.dragged) motion.endDrag(nowSeconds());
      cancelGesture();
      lastClickTime = -100;
      place(pos.x, pos.y);
      writeSettings(settings);
      render(true);
    },
    { capture: true },
  );

  window.addEventListener(
    'contextmenu',
    (event) => {
      if (!menu.hidden && menu.contains(event.target as Node)) {
        event.preventDefault();
        return;
      }
      if (!hitTest(event.clientX, event.clientY)) return;

      event.preventDefault();
      event.stopPropagation();

      if (motion.holding || gesture.dragged) motion.endDrag(nowSeconds());
      cancelGesture();
      lastClickTime = -100;
      render(true);
      openMenu(event.clientX, event.clientY);
    },
    { capture: true },
  );

  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') hideMenu();
  });

  window.addEventListener('pointerdown', (event) => {
    if (!menu.hidden && !menu.contains(event.target as Node)) hideMenu();
  });

  window.addEventListener('resize', () => {
    layoutVersion += 1;
    if (!gesture.pressed) place(pos.x, pos.y);
    positionSubmenu();
  });

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) return;
    setCursorOver(false);
    if (motion.playing) stopLaugh();
  });

  // ── 主循环与启动 ────────────────────────────────────────
  const html = document.documentElement;
  let cursorOver = false;
  const setCursorOver = (over: boolean) => {
    if (over === cursorOver) return;
    cursorOver = over;
    if (over) html.dataset.cursorOverride = 'drag';
    else if (html.dataset.cursorOverride === 'drag') delete html.dataset.cursorOverride;
  };

  /* 上一帧算过的命中输入：指针没动、菜单没开关、盒子没变时不必重测（也不必读布局） */
  const lastHit = { x: NaN, y: NaN, menuHidden: false, layout: -1, over: false };
  const hitAtPointer = (): boolean => {
    const menuHidden = Boolean(menu.hidden);
    if (
      lastHit.x === pointer.x &&
      lastHit.y === pointer.y &&
      lastHit.menuHidden === menuHidden &&
      lastHit.layout === layoutVersion
    ) {
      return lastHit.over;
    }
    const over = menuHidden && hitTest(pointer.x, pointer.y);
    lastHit.x = pointer.x;
    lastHit.y = pointer.y;
    lastHit.menuHidden = menuHidden;
    lastHit.layout = layoutVersion;
    lastHit.over = over;
    return over;
  };

  const tick = () => {
    requestAnimationFrame(tick);
    if (!assets) return;

    const now = nowSeconds();
    const over = hitAtPointer();
    setCursorOver(over);
    if (over) warmLaugh();

    const wasPlaying = motion.playing;

    motion.update(now, over, LAUGH_DURATION, BLINK_DURATION);

    if (wasPlaying && !motion.playing) {
      stopSound();
      render(true);
    } else {
      render();
    }
  };

  const boot = async () => {
    const core = await loadCoreAssets();
    if (!core) return;

    assets = core;
    idleMask = alphaOf(core.idle);
    sound = new LaughSound(PET_URLS.audio);
    sound.prepare();

    applyScale();
    if (settings.x !== null && settings.y !== null) place(settings.x, settings.y);
    else resetHome();

    root.dataset.ready = '';
    timeOrigin = performance.now();
    render(true);
    /* 只预热大笑开头的 3 帧；其余等用户把鼠标移到奶蛙身上再补齐 */
    preloadLaughFrames(core, 3);
    requestAnimationFrame(tick);
  };

  updateMenu();
  void boot();
}
