export interface NavLink {
  label: string;
  href: string;
  children?: NavLink[];
}

/** 导航唯一来源：主导航 + children 子菜单，组件只消费不定义 */
export const navLinks: NavLink[] = [
  { label: '首页', href: '/' },
  { label: '关于我', href: '/navigation/about' },
  { label: '图书', href: '/navigation/book' },
];
