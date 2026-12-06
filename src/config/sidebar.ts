export type SideCardType =
  | 'profile'
  | 'categories'
  | 'tags'
  | 'stats'
  | 'announcement'
  | 'calendar'
  | 'siteInfo';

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

/** 侧栏数据驱动：加一张卡片 = 往数组里加一项，不改组件 */
export const sidebarLayoutConfig: SidebarLayoutConfig = {
  enable: true,
  position: 'both',
  left: [
    { type: 'profile', enable: true, position: 'top' },
    { type: 'categories', enable: true, position: 'sticky' },
  ],
  right: [
    { type: 'tags', enable: true, position: 'top' },
    { type: 'stats', enable: true, position: 'sticky' },
  ],
};
