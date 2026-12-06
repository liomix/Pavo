export interface BannerConfig {
  enable: boolean;
  title: string;
  /** 副标题：开启打字机时按顺序循环，否则只显示第一条 */
  subtitle: string[];
  typewriter: {
    enable: boolean;
    /** 每字毫秒 */
    speed: number;
    /** 删除速度 */
    deleteSpeed: number;
    /** 整句打完后的停顿 */
    pause: number;
  };
}

/** 首屏只有文字；壁纸在 components/shell/Wallpaper.astro，换图去 src/assets/images/wallpaper/ */
export const bannerConfig: BannerConfig = {
  enable: true,
  title: 'Pavo',
  subtitle: ['慢一点，也没关系', '记录，是为了不忘'],
  typewriter: { enable: true, speed: 170, deleteSpeed: 90, pause: 2400 },
};
