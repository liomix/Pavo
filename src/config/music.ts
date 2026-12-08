/**
 * 音乐播放的曲目与默认值。
 *
 * 只放「数据」：有哪些歌、默认音量/模式。
 * 播放逻辑在 `lib/music.ts`，界面在 `components-pro/music/`。
 */

export interface Track {
  /** 曲名 */
  name: string;
  /** 歌手 */
  artist: string;
  /** 音频地址，相对站点根目录（public 下） */
  url: string;
  /** 封面；不写就用缺省唱片图 */
  cover?: string;
  /** LRC 歌词全文；这个版本先只留字段，界面上不开启 */
  lrc?: string;
}

export type PlayMode = 'list' | 'one' | 'random';

export interface MusicConfig {
  /** 曲目表，顺序即「列表循环」的顺序 */
  playlist: Track[];
  /** 缺省封面 */
  defaultCover: string;
  /** 默认音量 0–1 */
  volume: number;
  /** 默认播放模式 */
  playMode: PlayMode;
  /** 进站是否自动播放（多数浏览器会拦截，被拦时等第一次交互） */
  autoPlay: boolean;
}

export const musicConfig: MusicConfig = {
  playlist: [
    {
      name: '直到你降临',
      artist: '阿肆',
      url: '/music/直到你降临.m4a',
    },
  ],
  defaultCover: '/music/cover/default.svg',
  volume: 0.7,
  playMode: 'list',
  autoPlay: false,
};
