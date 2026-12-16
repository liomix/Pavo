import { formatDuration } from '@/lib/format/date';
import type { ReadingCalendar } from './types';

/**
 * 阅读热力图（GitHub 贡献图样式）的构建期计算：
 * 一年一屏：列 = 周，行 = 周日→周六，颜色深浅 = 当天阅读时长。
 * 档位按该年「有记录的那些天」的分位数切 4 档，稀疏年份也不会一片同色。
 */

const MS_DAY = 86_400_000;

/** 月份 / 星期短名：站点只有 zh-CN，直接写死，免得构建机 locale 影响输出 */
export const MONTH_LABELS = [
  '1月', '2月', '3月', '4月', '5月', '6月',
  '7月', '8月', '9月', '10月', '11月', '12月',
];
/** 周日开头，只显示 1 / 3 / 5（周一 / 周三 / 周五）做行标 */
export const WEEKDAY_LABELS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

export interface HeatmapCell {
  /** YYYY-MM-DD */
  key: string;
  seconds: number;
  /** 0（无记录）~ 4（最多） */
  level: number;
}

export interface HeatmapLabel {
  text: string;
  col: number;
}

export interface HeatmapYear {
  year: number;
  cols: number;
  cells: Array<HeatmapCell | null>;
  labels: HeatmapLabel[];
  activeDays: number;
  hoursText: string;
  empty: boolean;
}

const isoDate = (utcMillis: number) => new Date(utcMillis).toISOString().slice(0, 10);

export function buildHeatmapYear(
  year: number,
  days: ReadingCalendar['days'],
  today = new Date(),
): HeatmapYear {
  const jan1 = Date.UTC(year, 0, 1);
  const total = Math.round((Date.UTC(year + 1, 0, 1) - jan1) / MS_DAY);
  // 该年 1 月 1 日是周几（0 = 周日），决定第一列前面空几格
  const lead = new Date(jan1).getUTCDay();
  const cols = Math.ceil((lead + total) / 7);

  // 先统计有记录的天，用来算分位数和汇总
  const values: number[] = [];
  let seconds = 0;
  for (let i = 0; i < total; i++) {
    const s = days[isoDate(jan1 + i * MS_DAY)] ?? 0;
    if (s > 0) {
      values.push(s);
      seconds += s;
    }
  }
  values.sort((a, b) => a - b);

  const cut = (p: number) =>
    values.length ? values[Math.floor(p * (values.length - 1))] : 0;
  const cuts = values.length ? [cut(0.2), cut(0.45), cut(0.7), cut(0.9)] : [];
  const levelOf = (s: number) => {
    if (s <= 0) return 0;
    let level = 1;
    for (const threshold of cuts) if (s > threshold) level++;
    return Math.min(4, level);
  };

  // 列优先铺满：每 7 个格子一列（周日 → 周六）；今天之后的格子留空
  const todayKey = isoDate(today.getTime());
  const cells: Array<HeatmapCell | null> = [];
  for (let i = 0; i < cols * 7; i++) {
    const index = i - lead;
    if (index < 0 || index >= total) {
      cells.push(null);
      continue;
    }
    const key = isoDate(jan1 + index * MS_DAY);
    if (key > todayKey) {
      cells.push(null);
      continue;
    }
    const s = days[key] ?? 0;
    cells.push({ key, seconds: s, level: levelOf(s) });
  }

  // 月份标签：标在该月第一天所在的那一列，同一列只留一个
  const labels: HeatmapLabel[] = [];
  MONTH_LABELS.forEach((text, month) => {
    const dayIndex = Math.round((Date.UTC(year, month, 1) - jan1) / MS_DAY);
    const col = Math.floor((lead + dayIndex) / 7);
    if (labels.at(-1)?.col === col) return;
    labels.push({ text, col });
  });

  const hours = seconds / 3600;
  const hoursText =
    hours <= 0 ? '0' : hours >= 100 ? String(Math.round(hours)) : hours.toFixed(1);

  return {
    year,
    cols,
    cells,
    labels,
    activeDays: values.length,
    hoursText,
    empty: values.length === 0,
  };
}

/** 格子悬停提示文案：MM/DD · 1h 20m */
export function heatmapCellTip(cell: HeatmapCell): string {
  const date = cell.key.slice(5).replace('-', '/');
  return `${date} · ${formatDuration(cell.seconds)}`;
}
