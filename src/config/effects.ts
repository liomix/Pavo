/**
 * 背景特效目录：每个特效声明「只在哪个明暗生效」「属于哪些互斥组」。
 *
 * - theme：白天专属（樱花 / 雪花）只在浅色出现，夜晚专属（星空 / 萤火虫）只在深色出现；
 *   实际启停由 lib/effects 结合 html[data-theme] 判定，不懒加载、不在错误时段空跑。
 * - groups：共享任意一个组的两个特效互斥（开启一个会关掉同组的其它人），不写则可自由叠加。
 *     falling  满屏飘落：樱花 ↔ 雪花
 *     ground   底部近景：雪花 ↔ 萤火虫（参考站约定「与雪花互斥」）
 *   星空在远景夜空，和谁都不同组，因此可与樱花 / 雪花 / 萤火虫叠加。
 * - defaultEnabled：没存过偏好时的默认值（对齐参考站：星空默认开，其余默认关）。
 */
export type EffectId = 'sakura' | 'snow' | 'star' | 'firefly';
export type EffectTheme = 'light' | 'dark';

export interface EffectDefinition {
  id: EffectId;
  label: string;
  theme: EffectTheme;
  /** 互斥组：与另一特效只要共享一个组就互斥；不写 = 可自由叠加 */
  groups?: readonly string[];
  defaultEnabled: boolean;
}

export const effectDefinitions: EffectDefinition[] = [
  { id: 'sakura', label: '樱花', theme: 'light', groups: ['falling'], defaultEnabled: false },
  {
    id: 'snow',
    label: '雪花',
    theme: 'light',
    groups: ['falling', 'ground'],
    defaultEnabled: false,
  },
  { id: 'star', label: '星空', theme: 'dark', defaultEnabled: true },
  { id: 'firefly', label: '萤火虫', theme: 'dark', groups: ['ground'], defaultEnabled: false },
];
