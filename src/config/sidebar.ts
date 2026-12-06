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

/** 侧栏数据驱动：加一张卡片 = 往数组里加一项，不改组件 */
export const sidebarLayoutConfig: SidebarLayoutConfig = {
  enable: true,
  position: 'both',
  left: [
    { type: 'profile', enable: true, position: 'top' },
    { type: 'siteStats', enable: true, position: 'sticky' },
  ],
  right: [
    { type: 'notice', enable: true, position: 'top' },
    { type: 'dynamic', enable: true, position: 'sticky' },
  ],
};
