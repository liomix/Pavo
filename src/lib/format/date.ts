/** 全站统一 2026-12-07 这一种短格式：卡片列宽窄，长日期会撑破 */
export function formatDate(date: Date): string {
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');

  return `${date.getFullYear()}-${month}-${day}`;
}
