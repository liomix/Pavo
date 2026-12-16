/** 全站统一 2026-12-07 这一种短格式：卡片列宽窄，长日期会撑破 */
export function formatDate(date: Date): string {
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');

  return `${date.getFullYear()}-${month}-${day}`;
}

/** 动态卡片底部那行完整时间：2026-07-16 00:15（24 小时制，补零） */
export function formatDateTime(date: Date): string {
  const hour = `${date.getHours()}`.padStart(2, '0');
  const minute = `${date.getMinutes()}`.padStart(2, '0');

  return `${formatDate(date)} ${hour}:${minute}`;
}

/** 相对时间的两截：数字与单位分开，数字才好交给 NumberAnimated 去滚 */
export interface RelativeDateParts {
  /** 要滚动的数值；今天这种没有数字的场合是 null */
  value: number | null;
  /** 跟在数字后面的单位（天前 / 个月前 / 年前），无数字时就是整句文案 */
  unit: string;
}

/** 卡片上的相对时间：今天 / 28天前 / 1个月前 / 2年前 */
export function relativeDateParts(date: Date, now = new Date()): RelativeDateParts {
  const days = Math.floor((now.getTime() - date.getTime()) / 86_400_000);

  if (days <= 0) return { value: null, unit: '今天' };
  if (days < 30) return { value: days, unit: '天前' };

  const months = Math.floor(days / 30);
  if (months < 12) return { value: months, unit: '个月前' };

  return { value: Math.floor(months / 12), unit: '年前' };
}

/** 纯文本版本，给不需要数字动画的场合（列表卡等） */
export function formatRelativeDate(date: Date, now = new Date()): string {
  const { value, unit } = relativeDateParts(date, now);

  return value === null ? unit : `${value}${unit}`;
}

/** 时长（秒）：45m / 1h 20m / 2h；不足一分钟按一分钟算 */
export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0m';

  const totalMinutes = Math.max(1, Math.round(seconds / 60));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  if (hours <= 0) return `${minutes}m`;
  return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
}
