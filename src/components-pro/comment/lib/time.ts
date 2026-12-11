/**
 * 评论时间：比文章卡片细一档 —— 聊天里「3 天前」没有意义，
 * 需要的是「刚刚」「14:05」「昨天 14:05」。
 */
const pad = (value: number) => `${value}`.padStart(2, '0');

export function formatCommentTime(iso: string, now = new Date()): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';

  const clock = `${pad(date.getHours())}:${pad(date.getMinutes())}`;
  const startOfDay = (value: Date) => new Date(value.getFullYear(), value.getMonth(), value.getDate()).getTime();
  const days = Math.round((startOfDay(now) - startOfDay(date)) / 86_400_000);

  if (days <= 0) return clock;
  if (days === 1) return `昨天 ${clock}`;
  if (date.getFullYear() === now.getFullYear()) return `${date.getMonth() + 1}月${date.getDate()}日 ${clock}`;

  return `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日`;
}
