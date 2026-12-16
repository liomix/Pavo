/**
 * 3D 书架几何（按 Wenku8_Flutter 的 archive_wave.dart / archive_shelf_geometry.dart 复刻）
 * ----------------------------------------------------------------------------
 * 几何（原值，再统一乘缩放 s）：
 *   depthX .66 / depthY -.30  —— 斜投影方向（不做真透视）
 *   spine = 18、cover = 128、pitch = spine + 11 = 29、pull = cover*.84
 *   height = (cover-20)*166/118 + 54、baseY = -cover*depthY + height*.6 + 12
 *   railY(d) = d*2.5 + d²*0.45   —— 底部弧线，d 是「离中心几本书」
 * 书台基准宽度 520（原实现的 maxViewportWidth），按卡片宽度等比放大，上限 1.55 倍，
 * 由 s 控制所有尺寸与字号，所以放大时排版一起放大，不会出现「书变大字不变」。
 *
 * 每本书 = 三个面，全部用 CSS matrix() 斜投影：
 *   封面（最底层，只露出窄窄一条）→ 顶面（纸叠截面）→ 书脊（最上层）。
 *
 * 纯函数模块：构建期（Astro 模板）与浏览器（书架脚本）共用同一套算法。
 */

/** 斜投影方向 */
export const DEPTH_X = 0.66;
export const DEPTH_Y = -0.3;
/** 弧线的线性项：每离开中心一本书，底边下沉多少 */
const ROW_STEP = 2.5;
/** 弧线的二次项：越远沉得越快 */
const ROW_CURVE = 0.45;
/** 弧线最多算到几本书，再远就压平（原实现的 clamp ±7） */
const RAIL_CLAMP = 7;
/** 聚焦度半径：隔一本书以外完全回到队列 */
const RADIUS = 1.48;
/** 书台基准宽度 */
const BASE_WIDTH = 520;
/** 窄屏不缩得太小（手机上正好是 App 的尺寸） */
const MIN_SCALE = 0.85;
/** 宽屏的上限：再大书架就太高了 */
const MAX_SCALE = 1.55;
/** 书脊最多排几个字，再多就接一行省略号 */
const SPINE_MAX = 10;

const clamp = (value: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, value));

const mod = (a: number, b: number) => ((a % b) + b) % b;

export interface ShelfGeometry {
  /** 舞台宽度（240~1700） */
  w: number;
  /** 统一缩放系数：520 宽时正好 1 倍 */
  scale: number;
  cover: number;
  spine: number;
  pitch: number;
  height: number;
  footprint: number;
  pull: number;
  pullX: number;
  baseY: number;
  /** 舞台顶部留白：焦点书被抬起 + 沿深度斜切，最高点会比原点高一截 */
  headroom: number;
  /** 弧线的「槽位数 → 屏幕距离」压缩比，让弧线铺满可见宽度 */
  railK: number;
  stageHeight: number;
  matSpine: string;
  matTop: string;
}

export function shelfGeometry(width: number): ShelfGeometry {
  const w = clamp(width || 360, 240, 1700);
  const scale = clamp(w / BASE_WIDTH, MIN_SCALE, MAX_SCALE);
  const cover = 128 * scale;
  const spine = 18 * scale;
  const pitch = 29 * scale;
  const height = ((cover - 20 * scale) * 166) / 118 + 54 * scale;
  const footprint = spine + cover * DEPTH_X;
  const pull = cover * 0.84;
  const baseY = -cover * DEPTH_Y + height * 0.6 + 12 * scale;
  // 弧线的最大下沉：正好在 RAIL_CLAMP 本书处
  const maxDrop = (RAIL_CLAMP * ROW_STEP + RAIL_CLAMP ** 2 * ROW_CURVE) * scale;
  // 舞台顶部的空档：把整排上移，书架贴着卡片顶边
  const headroom = Math.max(0, 0.252 * cover + 12 * scale - 6);

  return {
    w,
    scale,
    cover,
    spine,
    pitch,
    height,
    footprint,
    pull,
    pullX: pull * DEPTH_X,
    baseY,
    headroom,
    railK: Math.min(1, RAIL_CLAMP / (w / pitch / 2)),
    stageHeight: Math.round(baseY + height + maxDrop + 14 - headroom),
    matSpine: 'matrix(1,0.1,0,1,0,0)',
    matTop: `matrix(1,0.1,${DEPTH_X},${DEPTH_Y},0,0)`,
  };
}

/**
 * 聚焦度 0~1：正好在焦点上为 1，隔着一个身位（RADIUS）以外为 0。
 * 抽出的距离、抬起量都按它加权。
 */
function focusWeight(d: number): number {
  const distance = Math.abs(d);
  return distance >= RADIUS ? 0 : Math.cos((distance / RADIUS) * (Math.PI / 2)) ** 2;
}

/** 底部弧线：书底边相对「最高点」的下沉量（px），入参是「离中心几本书」 */
function railY(d: number, geometry: ShelfGeometry): number {
  const c = clamp(d * geometry.railK, -RAIL_CLAMP, RAIL_CLAMP);
  return (c * ROW_STEP + c * c * ROW_CURVE) * geometry.scale;
}

export interface ShelfSlot {
  /** 槽位号（整数，可正可负，书位空间里唯一且不变） */
  key: number;
  /** 这本书在书架里的序号（0 起） */
  index: number;
  /** 它在书架里的编号（1 起，显示用） */
  number: number;
  /** 离焦点的距离（书位，小数） */
  d: number;
  weight: number;
  x: number;
  y: number;
  focused: boolean;
  /** 离中心 1 本以内才加载封面图 */
  near: boolean;
  /** 落地阴影的六边形（舞台坐标） */
  floor: string;
}

function buildSlot(
  key: number,
  d: number,
  index: number,
  logical: number,
  geometry: ShelfGeometry,
): ShelfSlot {
  const g = geometry;
  const weight = focusWeight(d);
  const pull = g.pull * weight * (1.24 - 0.24 * weight);
  const lift = weight * weight * (3 - 2 * weight);
  // 抽出后沿深度往观察者方向走：横向左偏 pull*depthX，纵向 +0.3*pull，再被 lift 抬起。
  // 书位基准线整体先右移 pullX，抽出的那本再减回去，正好落在正中。
  const x = g.w / 2 - g.footprint / 2 + g.pullX + d * g.pitch - pull * DEPTH_X;
  const y =
    railY(d, g) + g.baseY - pull * DEPTH_Y - g.height * 0.6 * lift - g.headroom;

  // 落地阴影：锚在书位的静止位置（不含抽出量），沿深度铺一条薄片
  const sx = g.w / 2 - g.footprint / 2 + g.pullX + d * g.pitch;
  const sy = railY(d, g) + g.baseY + g.height - g.headroom;
  const depthX = g.cover * DEPTH_X;
  const depthY = g.cover * DEPTH_Y;
  const tilt = 1.4 * g.scale;
  const lip = 10 * g.scale;
  const floor = [
    [sx, sy],
    [sx + g.spine, sy + tilt],
    [sx + g.spine + depthX, sy + tilt + depthY],
    [sx + depthX, sy + depthY],
    [sx + depthX - lip, sy + depthY + lip],
    [sx - lip, sy + lip],
  ]
    .map(([px, py]) => `${px.toFixed(1)},${py.toFixed(1)}`)
    .join(' ');

  return {
    key,
    index,
    number: index + 1,
    d,
    weight,
    x,
    y,
    focused: Math.abs(d) < 0.5,
    near: Math.abs(Math.round(logical) - key) <= 1,
    floor,
  };
}

/**
 * 当前该渲染哪些书：只画可能落进视口的槽位（两侧各留 2 个身位做缓冲）；
 * 书列首尾相连（和原实现一致，可无限滑）。只有一本书时固定画它一个。
 */
export function shelfSlots(
  logical: number,
  geometry: ShelfGeometry,
  count: number,
): ShelfSlot[] {
  if (count === 0) return [];
  if (count === 1) return [buildSlot(0, 0, 0, logical, geometry)];

  const span = Math.ceil(geometry.w / geometry.pitch / 2) + 2;
  const out: ShelfSlot[] = [];
  for (let key = Math.floor(logical) - span; key <= Math.ceil(logical) + span; key++) {
    out.push(buildSlot(key, key - logical, mod(key, count), logical, geometry));
  }
  return out;
}

/** 书位号 → 书架序号（负数取模也落回 0..count-1） */
export function bookIndexAt(key: number, count: number): number {
  return mod(key, count);
}

/**
 * 书脊上只排正题：括号里的注释（全集 / 插图版 / 第2版…）连同括号一起去掉，
 * 中英文括号都认；整名都是括号时回退原文，免得书脊空白。
 */
function stripBrackets(title: string): string {
  const stripped = title
    .replace(/[（(][^）)]*[）)]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return stripped || title.trim();
}

/** 书脊上的书名：逐字一行竖排，超过 10 个字截断并以「…」收尾 */
export function spineTitle(title: string): string {
  const glyphs = Array.from(stripBrackets(title));
  const shown =
    glyphs.length > SPINE_MAX ? [...glyphs.slice(0, SPINE_MAX), '…'] : glyphs;
  return shown.join('\n');
}
