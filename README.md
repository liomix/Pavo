# Pavo

个人博客。Node 26 · pnpm 12 · Astro 7 · TypeScript 6 · Tailwind 4（`@tailwindcss/vite`）· Markdown + Content Layer API。

## 链路

设计系统 → 基础组件 → 业务组件 → 布局 → 模块 → 页面（仅路由）

| # | 层 | 位置 | 只管一件事 | 可依赖 |
|---|----|------|-----------|--------|
| ① | 设计系统 | `src/design-system/` | 令牌与视觉原子 | 仅自身 |
| ② | 基础组件 | `src/components/` | 无业务语义的组合，只吃 props | ① |
| ③ | 业务组件 | `src/components-pro/` | 带非 UI 逻辑的通用业务块（评论、搜索、分享） | ①②、`lib`、`config` |
| ④ | 布局 | `src/layouts/` | 骨架与插槽 | ①②③ |
| ⑤ | 模块 | `src/features/` | 一个业务域的全部视图与逻辑 | ①②③④、`lib`、`config`、`content` |
| — | 页面 | `src/pages/` | 只有路由：挂载模块视图、取 entry | ⑤ |

`src/lib`、`src/config`、`src/content` 是旁路：UI 层可读，它们不 import 任何 UI、布局、模块或页面。依赖方向单向，不成环。

## 模块规则

- **模块之间零 import。** `home`、`post`、`navigation` 互不可见；两个模块要用同一段东西，就上移到 ③ 或 `lib`。上移是唯一的复用方式，不是复制。
- **模块只被 `src/pages/` 挂载**，反向禁止；模块自己选布局（视图内部套 ④），页面因此只剩一行挂载。
- **每个模块一个出口** `index.ts`，页面只从 `@/features/<name>` 取，不深入模块内部路径。
- **模块内四件套**：视图（`*Page.astro`）、`components/`（平级私有组件）、`lib/`（私有逻辑）、`types.ts`。私有物不进公共层。
- **navigation 是容器模块**：`about/`（关于我）、`book/`（图书）是导航子菜单对应的子模块，彼此零 import；横向共享只走 `navigation/_shared/`，且 `_shared/` 不得反向 import 任何子模块。**加一个子菜单 = 加一个目录**，其余文件不动。
- **子模块自带数据来源**：`about` 的长文读 `pages` 集合，`book` 的书目读 `books` 集合（`src/content/books/`）；子模块内部用 `lib/` 把集合转成视图要的形状。
- **子菜单只有一份来源**：`src/config/nav.ts` 的 `children`。模块内不重复定义菜单，只读。

## 目录即规则

- 所有 `components/` 目录都是平级，不建子目录；**文件名前缀就是隐式分组**（`Post*`、`Tag*`、`Seo*`、`Comment*`）。
- 只有 ③ 允许出现 `.client.tsx` —— 唯一向浏览器下发 JS 的层。② 的轻交互用内联 `<script>` 解决，不带框架。
- 数据从页面往下传，或由布局注入；② 不 import `lib`/`config`/`content`，自己不找数据。
- CSS 只在 `src/design-system/app.css` 引入一次；组件用工具类与令牌取值，不写裸色值。
- `public/` 原样直出；`src/assets/` 走 `astro:assets` 构建期优化。
- 路径统一走 `@/*` 别名，跨层引用一眼可见。

## 命令

```bash
pnpm dev       # 开发
pnpm build     # 构建
pnpm preview   # 预览产物
pnpm check     # astro check 类型校验
pnpm format    # 格式化
```
