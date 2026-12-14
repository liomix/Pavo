/**
 * 文章页配置：分享与打赏这两个「文章底部动作」的开关与内容。
 *
 * 只放数据与开关，不放样式 —— 视觉在 ShareButton / DonateButton 里。
 * 打赏收款码放在 public/sponsor 下，路径写在这里；留空则不显示打赏入口。
 */
export const postConfig = {
  /** 分享：文章底部的圆形分享按钮（展开平台入口） */
  share: {
    enable: true,
  },

  /** 打赏：金币按钮 + 赞赏弹窗 */
  sponsor: {
    enable: true,

    /** 收款码（相对 public 目录）；留空则不渲染打赏按钮 */
    qrCode: '/images/sponsor/wechat.jpg',

    /** 二维码下方的方式名 */
    qrLabel: '微信',

    /** 弹窗里的一句话用途说明 */
    usage: '打赏将用于服务器维护与内容创作，感谢你的支持。',
  },
} as const;
