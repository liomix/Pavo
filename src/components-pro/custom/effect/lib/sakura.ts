/**
 * 樱花特效的绘制参数（与参考站同一套数值）：数量 / 尺寸倍数 / 不透明度 / 每帧（60fps）速度。
 * 开关与明暗归属统一由 lib/effects 管，组件只管画。
 */
export const SAKURA_CONFIG = {
  count: 21,
  baseSize: 40,
  size: { min: 0.5, max: 1.1 },
  opacity: { min: 0.3, max: 0.9 },
  speed: {
    horizontal: { min: -1.7, max: -1.2 },
    vertical: { min: 1.5, max: 2.2 },
    rotation: 0.03,
    fade: 0.0003,
  },
} as const;
