import {
  effectDefinitions,
  type EffectDefinition,
  type EffectId,
  type EffectLayer,
  type EffectTheme,
} from '@/config/effects';
import { SCHEME_CHANGE } from '@/lib/moon_sun';

/**
 * 背景特效的状态层：全站唯一读写「哪个特效开着」的地方。
 *
 * 三层规则都在这里收口，特效组件只负责画：
 *   1. 明暗归属：只在 definition.theme 与当前 html[data-theme] 一致时生效；
 *   2. 互斥分组：共享任意一个 group 的两个特效互斥 —— 开启一个就关掉与它同组的其它人；
 *      不声明 groups 的（如星空）可与任何特效叠加；
 *   3. 持久化：localStorage pavo:effects 存 { id: boolean }，缺省按配置回填。
 *
 * 变更时广播 effects:change；明暗切换由 lib/moon_sun 广播 scheme:change，
 * 组件用 watchEffectActivation 同时听这两类事件来启停循环。
 */
export type EffectState = Record<EffectId, boolean>;

export const EFFECTS_STORAGE_KEY = 'pavo:effects';
export const EFFECTS_CHANGE = 'effects:change';
export const EFFECT_LAYERS_STORAGE_KEY = 'pavo:effect-layers';
export const EFFECT_LAYERS_CHANGE = 'effects:layers-change';

export type EffectLayerState = Partial<Record<EffectId, EffectLayer>>;

export const defaultEffectState: EffectState = Object.fromEntries(
  effectDefinitions.map(({ id, defaultEnabled }) => [id, defaultEnabled]),
) as EffectState;

/** 两个特效是否有互斥关系：只要共享任意一个互斥组 */
function conflictsWith(a: EffectDefinition, b: EffectDefinition): boolean {
  return Boolean(a.groups?.some((group) => b.groups?.includes(group)));
}

function normalizeState(saved: unknown): EffectState {
  const input =
    saved && typeof saved === 'object' ? (saved as Partial<Record<EffectId, unknown>>) : {};
  const state: EffectState = { ...defaultEffectState };

  for (const { id } of effectDefinitions) {
    if (typeof input[id] === 'boolean') state[id] = input[id];
  }

  /* 互斥组冲突的异常数据（同组开了多个）：只留定义顺序靠前的那个 */
  const active: EffectDefinition[] = [];
  for (const definition of effectDefinitions) {
    if (!state[definition.id]) continue;
    if (active.some((other) => conflictsWith(definition, other))) {
      state[definition.id] = false;
    } else {
      active.push(definition);
    }
  }

  return state;
}

export function readEffectState(): EffectState {
  try {
    const raw = localStorage.getItem(EFFECTS_STORAGE_KEY);
    if (raw) return normalizeState(JSON.parse(raw));
    /* 兼容旧版单独存的樱花开关（pavo:sakura），平滑并入统一状态 */
    if (localStorage.getItem('pavo:sakura') === 'true') return normalizeState({ sakura: true });
  } catch {
    /* 存储损坏就按默认走 */
  }
  return { ...defaultEffectState };
}

/** 当前生效的明暗：根属性优先，没有就看系统（首帧内联脚本已写好 data-theme） */
export function currentEffectTheme(): EffectTheme {  const theme = document.documentElement.dataset.theme;
  if (theme === 'light' || theme === 'dark') return theme;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

/** 特效此刻是否应该运行：开着 + 明暗对得上（桌面 / 减少动态等由各特效自己判断） */
export function isEffectActive(id: EffectId): boolean {
  const definition = effectDefinitions.find((item) => item.id === id);
  if (!definition || definition.theme !== currentEffectTheme()) return false;
  return readEffectState()[id];
}

export function setEffectEnabled(id: EffectId, enabled: boolean): void {
  const definition = effectDefinitions.find((item) => item.id === id);
  if (!definition) return;

  const state = readEffectState();
  if (enabled) {
    for (const other of effectDefinitions) {
      if (other.id !== id && conflictsWith(definition, other)) state[other.id] = false;
    }
  }
  state[id] = enabled;

  try {
    localStorage.setItem(EFFECTS_STORAGE_KEY, JSON.stringify(state));
  } catch {
    /* 存不下只影响下次访问，当前这次照样生效 */
  }
  window.dispatchEvent(new CustomEvent<EffectState>(EFFECTS_CHANGE, { detail: { ...state } }));
}

/** 特效图层：只针对配置里声明了 layer 的氛围特效，数据读的是用户偏好与默认值的合并 */
export function readEffectLayers(): EffectLayerState {
  const state: EffectLayerState = {};
  for (const { id, layer } of effectDefinitions) {
    if (layer) state[id] = layer;
  }
  try {
    const raw = localStorage.getItem(EFFECT_LAYERS_STORAGE_KEY);
    if (raw) {
      const saved = JSON.parse(raw) as Partial<Record<EffectId, unknown>>;
      for (const { id, layer } of effectDefinitions) {
        if (!layer || !saved || typeof saved !== 'object') continue;
        if (saved[id] === 'front' || saved[id] === 'back') state[id] = saved[id];
      }
    }
  } catch {
    /* 存储损坏就按默认层级走 */
  }
  return state;
}

/** 把层级写到根属性（data-effect-layer-<id>），特效 CSS 只认根属性，不关心自己怎么被切的 */
export function paintEffectLayers(state: EffectLayerState = readEffectLayers()): void {
  const root = document.documentElement;
  for (const { id, layer } of effectDefinitions) {
    if (!layer) continue;
    root.setAttribute(`data-effect-layer-${id}`, state[id] ?? layer);
  }
}

export function setEffectLayer(id: EffectId, layer: EffectLayer): void {
  const definition = effectDefinitions.find((item) => item.id === id);
  if (!definition?.layer) return;
  const state = readEffectLayers();
  if (state[id] === layer) return;
  state[id] = layer;
  try {
    localStorage.setItem(EFFECT_LAYERS_STORAGE_KEY, JSON.stringify(state));
  } catch {
    /* 存不下只影响下次访问，当前这次照样生效 */
  }
  paintEffectLayers(state);
  window.dispatchEvent(
    new CustomEvent<EffectLayerState>(EFFECT_LAYERS_CHANGE, { detail: { ...state } }),
  );
}

/** 在统一出口挂一次：首屏先同步根属性，之后监听本页切换与跨标签页改存储 */
export function initEffectLayers(): void {
  const paint = () => paintEffectLayers();
  paint();
  window.addEventListener(EFFECT_LAYERS_CHANGE, paint);
  window.addEventListener('storage', (event) => {
    if (event.key === null || event.key === EFFECT_LAYERS_STORAGE_KEY) paint();
  });
}

/** 订阅所有会让「该不该跑」变化的信号：开关、明暗切换、其它标签页改存储 */
export function watchEffectActivation(listener: () => void): void {
  window.addEventListener(EFFECTS_CHANGE, listener);
  window.addEventListener(SCHEME_CHANGE, listener);
  window.addEventListener('storage', (event) => {
    if (
      event.key === null ||
      event.key === EFFECTS_STORAGE_KEY ||
      event.key === 'pavo:sakura'
    ) {
      listener();
    }
  });
}
