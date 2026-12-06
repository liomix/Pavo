import type { IconName } from '@/components/Icon/icons';

/** 资料卡的社交入口：图标名走全站图标清单，写错在类型检查阶段就报错 */
export interface SocialLink {
  icon: IconName;
  label: string;
  href: string;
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
    /** 名字下面那行小字；留空只显示名字 */
    tagline: '死与草莓',
    /** 头像：public 路径或远程 URL。图片原样输出，mp4/webm 当视频循环播，gif 保留动画；留空用首字兜底 */
    avatar: '/images/avatar/avatar-motion.mp4',
    /** 视频头像的首帧封面，视频还没解出第一帧时先显示它 */
    avatarPoster: '/images/avatar/avatar-motion-poster.webp',
    /** 资料卡底部按钮地址；留空不显示 */
    github: '',
    /** 社交图标：href 为空的直接跳过，填了就出现 */
    socials: [
      { icon: 'github', label: 'GitHub', href: '' },
      { icon: 'instagram', label: 'Instagram', href: '' },
      { icon: 'music', label: '音乐', href: '' },
      { icon: 'mail', label: '邮箱', href: '' },
    ] satisfies SocialLink[],
  },
  pagination: {
    postsPerPage: 10,
  },
};
