import type { IconName } from '@/components/Icon/icons';

export interface NavLink {
  label: string;
  href: string;
  /** 菜单项图标；不填就只有文字 */
  icon?: IconName;
  children?: NavLink[];
}

/** 导航唯一来源：主导航 + children 子菜单，组件只消费不定义 */
export const navLinks: NavLink[] = [
  { label: '首页', href: '/', icon: 'house' },
  { label: '关于我', href: '/navigation/about', icon: 'user' },
  { label: '图书', href: '/navigation/book', icon: 'book-open' },
];
