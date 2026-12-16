/**
 * 图书页（微信读书）配置。
 *
 * 数据只抓一次：构建期 + 本地还没有图书数据（src/content/books/books.json）时，
 * 走微信读书官方 Agent Gateway 拉书架 / 统计 / 热力图并落盘；只要这份数据还在，
 * 构建和 dev 都只读它、绝不再请求接口。想手动刷新数据跑 `pnpm update:book`；
 * 删掉 books.json 后下一次 `pnpm build` 也会重新抓取。
 *
 * API Key 只读环境变量 WXREAD_API_KEY（https://weread.qq.com/r/weread-skills 获取），
 * 不进配置文件、不进仓库。
 */
export const booksConfig = {
  /** 页面标题（也进 <title>） */
  title: '图书',
  /** 页面描述（也进 meta description） */
  description: '微信读书书架与阅读时长统计',
  /** 书架最多展示多少本（按最近阅读时间倒序），0 表示全部 */
  limit: 0,
  /** 是否显示顶部三项阅读概览（日均 / 本月 / 累计） */
  showStats: true,
  /** 是否显示阅读时间热力图 */
  showHeatmap: true,
  /** 热力图往回取多少年（含当年，1~10），只保留有记录的年份 */
  heatmapYears: 3,
  /** 是否补全书籍详情（简介 / 字数 / 评分）；每本书多 2 个请求，书架多可以关掉 */
  showDetail: true,
  /** 网关版本号，需与微信读书官方 Skill 版本一致；返回 upgrade_info 时调高 */
  skillVersion: '1.0.5',
  /** 请求超时（毫秒） */
  timeout: 8000,
};

export type BooksConfig = typeof booksConfig;
