import type { FaIconName, IconName } from '@/components/Icon/icons';

export interface NavLink {
  label: string;
  /** 一级分组本身不跳转（下拉触发器），只有二级项需要地址 */
  href?: string;
  /** 菜单项图标；不填就只有文字 */
  icon?: IconName | FaIconName;
  /** 站外链接：新标签打开，并在标签右侧带一个外链角标 */
  external?: boolean;
  /** 有 children 就是一级分组，渲染成下拉；没有就是普通链接 */
  children?: NavLink[];
}

/** 导航唯一来源：一级分组 + 二级菜单，组件只消费不定义。
 *
 *  结构照参考站（我的 / 文章 / 社交 / 链接），只挂本站在计划内的页面：
 *  归档、系列、动态、友链、留言这些参考站有、本站没有的页面不写进来，
 *  免得点出一个死链 —— 想加就把对应目录建好再补一行。 */
export const navLinks: NavLink[] = [
  {
    label: '我的',
    icon: 'user',
    children: [
      { label: '关于我', href: '/navigation/about', icon: 'address-card' },
      { label: '图书', href: '/navigation/book', icon: 'book-open' },
    ],
  },
  {
    label: '文章',
    icon: 'newspaper',
    children: [
      { label: '归档', href: '/navigation/archive', icon: 'calendar' },
      { label: '分类', href: '/navigation/categories', icon: 'folder-open' },
      { label: '标签', href: '/navigation/tags', icon: 'tags' },
      { label: '全部文章', href: '/posts', icon: 'file-lines' },
    ],
  },
  {
    label: '链接',
    icon: 'link',
    children: [
      {
        label: 'GitHub',
        href: 'https://github.com/liomix',
        icon: 'github',
        external: true,
      },
    ],
  },
];
