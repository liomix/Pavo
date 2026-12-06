/** 动态卡内容：一句话一条，按时间倒序手写。
 *  还没有后端，先用配置顶着；将来接了接口，只换这一处数据来源。 */
export interface DynamicEntry {
  /** 展示用日期时间，写法随意：2026-07-15 10:11 */
  time: string;
  text: string;
  /** 置顶的在时间后面加一枚小标 */
  pinned?: boolean;
}

export const dynamicsConfig = {
  /** 卡上最多显示几条，其余走「更多」 */
  limit: 3,
  /** 「更多动态」的跳转地址；留空只显示条数，不做死链 */
  moreHref: '',
  items: [
    { time: '2026-07-15 10:11', text: '又是美好的一天。', pinned: true },
    {
      time: '2026-07-16 00:15',
      text: '飞鸟之光自无常的夜里亮起，夜猫在永恒的明天里。',
    },
    { time: '2026-07-15 10:06', text: '这是一条测试动态！' },
    { time: '2026-07-14 21:40', text: '把首页的三栏重新排了一遍，卡片终于不打架了。' },
  ] satisfies DynamicEntry[],
};
