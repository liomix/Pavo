/** 全站图标清单：唯一来源。
 *  astro.config 的 include 只把这里登记的图标载入构建（离线、构建期内联），
 *  <Icon name> 的类型也由它推导，写错名字在类型检查阶段就报错。
 *  新增图标：这里加一条 Lucide 原名（https://lucide.dev/icons），重启 dev 生效。 */
export const iconNames = [
  'activity',
  'arrow-up-right',
  'book-open',
  'calendar',
  'chevron-down',
  'chevron-right',
  'clock',
  'eye',
  'github',
  'house',
  'instagram',
  'mail',
  'megaphone',
  'music',
  'sparkles',
  'user',
  'x',
] as const;

export type IconName = (typeof iconNames)[number];
