import type { ImageMetadata } from 'astro';
import light1 from '@/assets/wallpaper/wallpaper-light-1.png';
import light2 from '@/assets/wallpaper/wallpaper-light-2.jpg';
import dark1 from '@/assets/wallpaper/wallpaper-dark-1.jpg';
import dark2 from '@/assets/wallpaper/wallpaper-dark-2.jpg';

/**
 * 站点壁纸目录：白天、夜晚各一套，各自只在本明暗下出现与可选。
 *
 * 新增壁纸：图放 src/assets/wallpaper/ → 这里加一条，并同步两处按 id 显隐的地方：
 * layouts/shell/Wallpaper.astro 的显隐规则、layouts/BaseLayout.astro 的首帧脚本。
 */
export type WallpaperTheme = 'light' | 'dark';

export interface WallpaperOption {
  /** 全站唯一：主题-序号 */
  id: string;
  theme: WallpaperTheme;
  /** 设置面板里的称呼（前面会带上「白天 / 夜晚」） */
  label: string;
  image: ImageMetadata;
}

export const wallpapers: WallpaperOption[] = [
  { id: 'light-1', theme: 'light', label: '壁纸 1', image: light1 },
  { id: 'light-2', theme: 'light', label: '壁纸 2', image: light2 },
  { id: 'dark-1', theme: 'dark', label: '壁纸 1', image: dark1 },
  { id: 'dark-2', theme: 'dark', label: '壁纸 2', image: dark2 },
];

/** 每套的默认壁纸：没选过、存储损坏或旧数据时的落点 */
export const defaultWallpapers: Record<WallpaperTheme, string> = {
  light: 'light-1',
  dark: 'dark-1',
};
