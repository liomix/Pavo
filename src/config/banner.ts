export interface BannerConfig {
  enable: boolean;
  /** 壁纸：public 下的路径（'/images/wallpaper.jpg'）或远程 URL；留空则用主题色渐变兜底 */
  wallpaper?: string;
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

export const bannerConfig: BannerConfig = {
  enable: true,
  wallpaper: '',
  title: 'Pavo',
  subtitle: ['慢一点，也没关系', '记录，是为了不忘'],
  typewriter: { enable: true, speed: 170, deleteSpeed: 90, pause: 2400 },
};
