/** 全站统一 2026-12-07 这一种短格式：卡片列宽窄，长日期会撑破 */
export function formatDate(date: Date): string {
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');

  return `${date.getFullYear()}-${month}-${day}`;
}

/** 卡片上的相对时间：今天 / 28天前 / 1个月前 / 2年前 */
export function formatRelativeDate(date: Date, now = new Date()): string {
  const days = Math.floor((now.getTime() - date.getTime()) / 86_400_000);

  if (days <= 0) return '今天';
  if (days < 30) return `${days}天前`;

  const months = Math.floor(days / 30);
  if (months < 12) return `${months}个月前`;

  return `${Math.floor(months / 12)}年前`;
}
