# Pavo

个人博客。Node 26 · pnpm 12 · Astro 7 · TypeScript 6 · Tailwind 4（`@tailwindcss/vite`）· Markdown + Content Layer API · 零前端框架（只有内联 `<script>` 与少量 `.ts` 行为模块）。

## 命令

```bash
pnpm install
pnpm dev       # http://localhost:4321
pnpm check     # astro check：类型、模板、a11y 诊断
pnpm build     # 产出 dist/（纯静态，无 adapter）
pnpm preview   # 预览构建产物
pnpm format    # prettier（注意：会重写 {expr && (...)} 一类写法，非必要别跑）
pnpm update:book # 手动重抓微信读书数据覆盖 src/content/books/books.json（需 WXREAD_API_KEY）
```

## 链路

设计系统 → 基础组件 → 业务组件 → 布局 → 模块 → 页面（仅路由）

| #   | 层       | 位置                  | 只管一件事                                                                   | 可依赖                           |
| --- | -------- | --------------------- | ---------------------------------------------------------------------------- | -------------------------------- |
| ①   | 设计系统 | `src/design-system/`  | 令牌与视觉原子（`app.css` 是唯一 CSS 入口）                                  | 仅自身                           |
| ②   | 基础组件 | `src/components/`     | 无业务语义的组合，只吃 props                                                 | ①                                |
| ③   | 业务组件 | `src/components-pro/` | 带非 UI 逻辑的通用业务块（评论、导航、标签栏、悬浮钮…）                      | ①②、`lib`、`config`              |
| ④   | 布局     | `src/layouts/`        | 骨架与插槽（`BaseLayout` / `ThreeColLayout` / `SingleColLayout` + `shell/`） | ①②③                              |
| ⑤   | 模块     | `src/features/`       | 一个业务域的全部视图与逻辑                                                   | ①②③④、`lib`、`config`、`content` |
| —   | 页面     | `src/pages/`          | 只有路由：取数据、挂载模块视图                                               | ⑤                                |

`src/lib`、`src/config`、`src/content` 是旁路：UI 层可读，它们不 import 任何 UI、布局、模块或页面。依赖方向单向，不成环。

## 目录

```
src/
├─ design-system/   app.css + tokens/{color,shape,typography,elevation,glass,motion}
├─ components/      Anchor Button Container EmptyState Font Glass Icon LottieIcon
│                   NumberAnimated Pagination Popup ScrollBar Skeleton Switch Tag Tooltip …
├─ components-pro/  按域分目录：comment/ nav-bar/ tab-nav-bar/ floating-button/ search/
│                   settings/ music/ like/ side-card/ post-count/ visitor-count/ custom/
├─ layouts/         BaseLayout ThreeColLayout SingleColLayout + shell/{SiteHeader SiteFooter Wallpaper PageHeader}
├─ features/        home/ · post/{shared,styles} · nav-bar/{about archiving book categories
│                   dynamic friends guestbook series tags shared}
├─ pages/           index.astro · posts/[...slug].astro · nav-bar/*.astro · search-index.json.ts
├─ lib/             行为层：theme popup lottie music search toc immersive cursor posts reading-time seo …
├─ config/          site nav sidebar post music notice dynamics banner api
├─ content/         posts（本地内容，git 忽略）· dynamic · books（微信读书图书快照 books.json）
└─ assets/          图标 SVG、Lottie、壁纸、光标（走 astro:assets）
```

## 模块规则

- **模块之间零 import。** `home`、`post`、`nav-bar` 互不可见；两处要用同一段东西，就上移到 ③ 或 `lib`——上移是唯一的复用方式，不是复制。
- **模块只被 `src/pages/` 挂载**，反向禁止。页面只做一行挂载（`<ArchivePage />`），布局由视图内部自己套。
- **没有 `index.ts` 出口**：页面按需深入 `@/features/<模块>/<域>/<视图>.astro`，路径即结构。
- **模块内形态**：视图 `*Page.astro`、`shared/`（域内共用视图）、`lib/`（域内逻辑）、`styles/`（域内全局样式，如 `post/styles/immersive.css`）。
- **`nav-bar` 是容器模块**：`about/ book/ archiving/ categories/ tags/ series/ dynamic/ friends/ guestbook/` 是一批平级子模块，彼此零 import；横向共享只走 `nav-bar/shared/`，且 `shared/` 不反向 import 任何子模块。**加一个子菜单 = 加一个目录 + 一个 `pages/nav-bar/*.astro`**。
- **子菜单只有一份来源**：`src/config/nav.ts` 的 `children`，模块内不重复定义。

## 目录即规则

- `components/` 平级文件，**文件名前缀就是隐式分组**（`Post*`、`Seo*`、`Comment*`）；`components-pro/` 按域建目录，域内可再分 `shared/`（域内共用）、`style/`（需全局生效的 CSS）、`lib/`（域内逻辑）。
- 所有组件都是 `.astro`；`<script>` 里可以写内联 TS，跨组件复用的行为沉到 `src/lib/`。没有 `.tsx`、没有客户端框架、没有 hydration。
- 数据从页面往下传，或由布局注入；② 不 import `lib`/`config`/`content`，自己不找数据。
- CSS 只在 `src/design-system/app.css` 引入一次；组件用工具类与令牌取值，不写裸色值，**不用 `!important` 清单去压布局**。
- `public/` 原样直出；`src/assets/` 走 `astro:assets` 构建期优化。路径统一走 `@/*` 别名。

## 几个约定好的接口

- **图标唯一出口**：`<Icon name>` —— Lucide 写原名、Font Awesome 写 `faIcons` 的 key、自备 SVG 放 `src/assets/icons/`（文件名即名，需进 `customIcons`）。**新增图标要重启 dev**，否则 astro-icon 找不到（开发期同理）。
- **状态放根属性**：主题 `data-theme`、滚动条 `data-scrollbar`、导航收起 `data-nav-hidden`、页面身份 `data-page="post"`、沉浸态 `data-immersive` / `data-immersive-toc`。样式只认属性，组件不感知模式。
- **弹窗滚动锁**：`Popup` 用 `dialog::backdrop { overflow: hidden; overscroll-behavior: contain }`，不给 `html/body` 加 `overflow: hidden`。
- **提示**：`Tooltip` 属性驱动（`data-tip`），不写原生 `title`。

## 写作

文章放 `src/content/posts/*.md`（scheme 见 `src/content.config.ts`）：

```yaml
title: 必填
published: 2025-01-01 # 必填
updated: 2025-02-01 # 可选
description: ''
tags: []
category: ''
series: '' # 同系列的按发布时间连成连载
image: /images/post-cover/default.png
draft: false
pinned: false
```

动态放 `src/content/dynamic/*.md`：`published` 必填，另有 `location` / `images` / `likes` / `comments` / `pinned`。正文就是 markdown 本身。

## 配置入口

| 文件                                 | 管什么                                                      |
| ------------------------------------ | ----------------------------------------------------------- |
| `src/config/site.ts`                 | 站点标题、作者、社交链接、分页                              |
| `src/config/nav.ts`                  | 导航一级分组与二级菜单（唯一来源）                          |
| `src/config/sidebar.ts`              | 侧栏有哪些卡、放左还是右                                    |
| `src/config/post.ts`                 | 文章页文案、赞赏 / 分享开关                                 |
| `src/config/music.ts`                | 播放列表                                                    |
| `src/config/books.ts`                | 图书页文案与抓取选项（快照 `src/content/books/books.json`，Key 走 `WXREAD_API_KEY`） |
| `src/config/api.ts`                  | 后端地址（`PUBLIC_API_BASE`，默认 `http://localhost:8080`） |
| `src/design-system/tokens/color.css` | 主题色相 `--hue` 与全部颜色令牌                             |

## 部署

`pnpm build` 产出纯静态 `dist/`，任意静态托管都行；`astro.config.ts` 的 `site` 改成自己的域名（sitemap、canonical 用它）。评论走后端（`PUBLIC_API_BASE`），其余功能全在构建期完成。
