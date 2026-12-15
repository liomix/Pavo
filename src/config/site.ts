import type { FaIconName, IconName } from '@/components/Icon/icons';

/** 资料卡的社交入口：图标名走全站图标清单，写错在类型检查阶段就报错 */
export interface SocialLink {
  icon: IconName | FaIconName;
  label: string;
  href: string;
  /** 品牌色：悬停填充与 tooltip 的底色。可以是渐变，直接写 CSS 值 */
  brand: string;
}

/** 头像右下角状态徽章：关掉就整块不渲染，配置留着随时可开 */
export interface ProfileStatus {
  enabled: boolean;
  /** 悬浮后从图标右侧展开的文字；留空只显示图标 */
  text: string;
  /** 图标名，留空退化成一个小圆点 */
  icon: IconName | FaIconName | '';
  /** 图标与圆点颜色，留空跟随主题色 */
  color: string;
}

export const siteConfig = {
  title: 'Pavo',
  description: '个人博客',
  lang: 'zh-CN',
  /** 建站日期：站点信息卡按它算运行天数 */
  startDate: '2025-01-01',
  author: {
    name: 'Liomix',
    bio: '记录与整理',
    /** 名字下面那行小字；留空只显示名字。宽度不够时按比例缩字号，不换行 */
    tagline: '死与草莓',
    /** 头像：public 路径或远程 URL。图片原样输出，mp4/webm 当视频循环播，gif 保留动画；留空用首字兜底 */
    avatar: '/images/avatar/avatar-motion.mp4',
    /** 视频头像的首帧封面，视频还没解出第一帧时先显示它 */
    avatarPoster: '/images/avatar/avatar-motion-poster.webp',
    /** 资料卡底部按钮地址；留空不显示 */
    github: 'https://github.com/liomix',
    /** 头像右下角状态徽章（参考站默认关，这里保持一致）；开启后 hover 展开文字 */
    status: {
      enabled: false,
      text: 'Cold',
      icon: 'snowflake',
      color: '#3b82f6',
    } satisfies ProfileStatus,
    /** 社交图标：href 为空的直接跳过，填了就出现 */
    socials: [
      {
        icon: 'discord',
        label: 'Discord',
        href: 'https://discord.com/',
        brand: '#5865f2',
      },
      {
        icon: 'instagram',
        label: 'Instagram',
        href: 'https://www.instagram.com/',
        brand: 'linear-gradient(45deg, #405de6, #5b51db, #b33ab4, #c135b4, #e1306c, #fd1f1f)',
      },
      {
        icon: 'tiktok',
        label: 'Tiktok',
        href: 'https://www.tiktok.com/',
        brand: 'linear-gradient(45deg, #25f4ee, #fe2c55)',
      },
      {
        icon: 'envelope',
        label: 'Email',
        href: 'mailto:liomix2077@qq.com',
        brand: '#ea4335',
      },
    ] satisfies SocialLink[],
  },
  pagination: {
    /* 9 张卡片 = 桌面 3 列 × 3 行，满满一屏 */
    postsPerPage: 9,
  },
};
