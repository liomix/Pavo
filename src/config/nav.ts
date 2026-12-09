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
 *  分组与菜单项照参考站：我的 / 文章 / 社交 / 链接，二级项的名字和图标也照它
 *  （图标走 FA，与导航栏其余部分同一套造型）。
 *
 *  其中动态、系列、友链、留言这几个页面本站还没建，地址先按 /navigation/<名字> 挂上，
 *  等页面落地就不用再动导航；点进去目前是 404。 */
export const navLinks: NavLink[] = [
  {
    label: '我的',
    icon: 'user',
    children: [
      { label: '关于我', href: '/navigation/about', icon: 'address-card' },
      { label: '图书', href: '/navigation/book', icon: 'book-open' },
      { label: '动态', href: '/navigation/dynamic', icon: 'comments' },
    ],
  },
  {
    label: '文章',
    icon: 'file-lines',
    children: [
      { label: '归档', href: '/navigation/archive', icon: 'box-archive' },
      { label: '分类', href: '/navigation/categories', icon: 'folder-open' },
      { label: '标签', href: '/navigation/tags', icon: 'tags' },
      { label: '系列', href: '/navigation/series', icon: 'layer-group' },
    ],
  },
  {
    label: '社交',
    icon: 'user-group',
    children: [
      { label: '友链', href: '/navigation/friends', icon: 'link' },
      { label: '留言', href: '/navigation/guestbook', icon: 'comment-dots' },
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
