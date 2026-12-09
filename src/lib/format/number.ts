/** 计数展示：过万折成 1.2w，其余原样 —— 动态卡的点赞数会到四位数，不折会把按钮撑宽 */
export function formatCount(value: number): string {
  if (value < 10_000) return String(value);

  const wan = value / 10_000;
  const text = wan >= 100 ? String(Math.round(wan)) : wan.toFixed(1);

  return `${text.replace(/\.0$/, '')}w`;
}
