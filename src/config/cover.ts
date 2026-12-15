/**
 * 文章封面的三态模型（content schema 归一化后的形状）：
 *   none   —— 不使用封面（卡片 / 归档渲染纯文字）
 *   custom —— 自定义封面：本地路径或任意图片 URL，原样使用
 *   remote —— 外链图：运行时按关键词聚合搜索，拿到前显示默认封面
 */
export type CoverConfig =
  | { mode: 'none' }
  | { mode: 'custom'; src: string }
  | { mode: 'remote'; query?: string };
