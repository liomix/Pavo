/**
 * 背景特效「奶使降临」的外部唤起接口。
 *
 * 组件本身在 layouts/shell/Effect.astro 统一挂载；桌宠菜单或其它入口只调
 * summonNaiShi()，不直接碰特效 DOM，也不依赖 NaiShiEffect.astro 是否已加载。
 */
export const NAISHI_SUMMON_EVENT = 'pavo:nai-shi-summon';

export function summonNaiShi(): void {
  window.dispatchEvent(new CustomEvent(NAISHI_SUMMON_EVENT));
}
