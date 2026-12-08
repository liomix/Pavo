export type SideCardType = 'profile' | 'siteStats' | 'notice' | 'dynamic';

export interface SideCardConfig {
  type: SideCardType;
  enable: boolean;
  position: 'top' | 'sticky';
  showOnPostPage?: boolean;
}

export interface SidebarLayoutConfig {
  enable: boolean;
  position: 'left' | 'right' | 'both';
  left: SideCardConfig[];
  right: SideCardConfig[];
}

/** 侧栏数据驱动：加一张卡片 = 往数组里加一项，不改组件。
 *
 *  position 是「想不想吸顶」的意图：真正生效的只有每列最后一张卡
 *  （它后面没有兄弟卡，不会被滚上来的卡盖住）。
 *  图书页只挑 profile 一张卡，它就成了那一列的最后一张，于是资料卡会跟着吸住。 */
export const sidebarLayoutConfig: SidebarLayoutConfig = {
  enable: true,
  position: 'both',
  left: [
    { type: 'profile', enable: true, position: 'sticky' },
    { type: 'siteStats', enable: true, position: 'sticky' },
  ],
  right: [
    { type: 'notice', enable: true, position: 'top' },
    { type: 'dynamic', enable: true, position: 'sticky' },
  ],
};
