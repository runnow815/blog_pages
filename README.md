# runnow815 · 技术博客

基于 **VitePress 1.6.4 + Vue 3** 的个人技术博客，暗黑科技风，纯静态、无后端，push 到 `main` 由 GitHub Actions 自动构建并发布到 GitHub Pages。

- 博客地址：https://runnow815.github.io/blog_pages/
- 在线发布页：https://runnow815.github.io/blog_pages/publish.html

## 特性

- **暗黑科技风主题**：深蓝黑背景 + 霓虹粉 / 电光蓝 / 荧光绿辉光，代码块由 Shiki（`one-dark-pro`）高亮
- **笔记文件树**：`blog/posts/` 支持任意层级子文件夹，站点侧边栏在构建时递归扫描目录自动生成，不再手写
- **草稿机制**：frontmatter 写 `draft: true` 的笔记不生成页面、不进文章列表 / 侧栏 / 站内搜索；点「正式发布」去掉标记才上线
- **在线发布页**（单文件 `blog/public/publish.html`，零外部依赖）：
  - 左侧笔记树：新建文件夹 / 笔记、重命名、删除、拖拽移动（全部通过一次 commit 原子提交）
  - 编辑区：标题 / 日期 / 标签 / Markdown 正文，右侧实时预览（零依赖轻量语法高亮 + KaTeX 数学公式）
  - 本地草稿：本机未发布的改动按笔记路径自动保存在浏览器 `localStorage`
  - 导入 Markdown：支持多选 `.md` 文件或整个文件夹递归导入，重名先确认；缺 frontmatter 自动补齐并标为草稿
  - 发布后轮询 GitHub Actions 状态，直到显示「已上线」并给出文章链接
- **数学公式与上标**：正文支持 `$...$` 行内公式、`$$...$$` 块级公式（正式页由 MathJax 构建时渲染成 SVG，发布页预览用自托管 KaTeX（`blog/public/vendor/katex/`）实时渲染），以及 Typora 风格的简单上标 `^...^`（如 `10^6^`）；写法见《数学公式怎么写：本站 LaTeX 语法速查与避坑》
- **站内中文搜索**：MiniSearch 按汉字逐字切分 + 标题权重提升

## 快速开始

要求 Node.js >= 18（CI 使用 Node 20），包管理器使用 npm。

```bash
npm install       # 安装依赖
npm run dev       # 本地开发，默认 http://localhost:5173/
npm run build     # 生产构建，产物在 blog/.vitepress/dist
npm run preview   # 本地预览构建产物，默认 http://localhost:4173/
```

## 写一篇博客

### 方式一：在线发布页（推荐）

1. 打开 https://runnow815.github.io/blog_pages/publish.html
2. 首次使用点右上角 **Token 设置**，粘贴 Fine-grained PAT 并保存
   - 在 [GitHub Token 设置](https://github.com/settings/personal-access-tokens) 生成
   - 仅授权仓库 `runnow815/blog_pages`，权限只需 **Contents: Read and write**
   - Token 只存在当前浏览器的 `localStorage`，不会进代码或上传到别处
3. 在左侧选中文件夹（或根目录「全部笔记」），点 `＋ 笔记` 新建草稿
4. 填写标题、日期、标签和正文，右侧实时预览
5. 点 **正式发布**：提交到 `main` 并去掉 `draft: true`，等待 1–2 分钟即可上线
6. 左侧树悬停可 `改` / `删`；拖拽笔记可移动到其他文件夹

> 注意：本仓库是公开仓库，提交到仓库的草稿文件同样可以被查看，请勿存放私密内容。

### 方式二：手动写 Markdown 并 push

在 `blog/posts/` 下新建 `<slug>.md`（可放入子文件夹分类）：

```markdown
---
title: 文章标题
date: 2026-12-20
tags: [Java, 随笔]
---

# 文章标题

开头一两句摘要，会显示在文章列表卡片上。

<!-- more -->

## 正文从这开始
```

- 正文开头的 `# 标题` 必须保留：它是页面大标题，也是站内搜索命中标题的来源
- 摘要为 `<!-- more -->` 之前的内容
- 需要暂不上线时加上 `draft: true`
- 图片放到 `blog/public/images/posts/`，正文写 `![说明](/images/posts/xxx.png)`（构建时自动带上仓库子路径）
- 提交推送即可触发部署：

```bash
git add blog && git commit -m "post: 文章标题" && git push origin main
```

## 目录结构

```text
blog_test/
├── .github/workflows/deploy.yml     # push main 触发构建并部署到 GitHub Pages
├── blog/                            # VitePress 站点源码目录
│   ├── .vitepress/
│   │   ├── config.mts               # 站点配置；递归扫描 posts 自动生成侧栏、排除草稿
│   │   ├── posts.data.ts            # 文章数据加载器（posts/**/*.md，过滤草稿）
│   │   └── theme/                   # 自定义主题与 dark-tech.css 暗黑科技风样式
│   ├── posts/                       # 笔记 / 文章目录，支持子文件夹
│   │   ├── index.md                 # 文章列表页
│   │   └── *.md                     # 文章与草稿
│   ├── public/
│   │   ├── publish.html             # 在线一键发布页（笔记树 / 预览 / 导入）
│   │   ├── favicon.svg
│   │   └── images/posts/            # 文章配图
│   ├── index.md                     # 首页
│   └── about.md                     # 关于页
├── docs/                            # 工程文档（不参与构建）
├── scripts/patch-vitepress-search.mjs
└── package.json
```

## 部署说明

- 推送到 `main` 后，`.github/workflows/deploy.yml` 使用 Node 20 执行 `npm ci && npm run build` 并部署到 GitHub Pages
- `base` 自动读取 Actions 环境变量 `GITHUB_REPOSITORY` 推导为 `/<repo>/`，本地开发与构建使用 `/`
- 新笔记带 `draft: true` 时仍会触发构建，但该页面会被 `srcExclude` 排除、不进入文章列表与搜索
- 重命名或移动笔记 / 文件夹会改变链接，旧链接会失效（页面不生成跳转）

## 更多文档

- [docs/PROJECT_SPEC.md](docs/PROJECT_SPEC.md)：项目规范（技术栈、命令、写作规范等）
- [docs/PROJECT_CONSTRAINTS.md](docs/PROJECT_CONSTRAINTS.md)：项目约束
- [docs/PROJECT_STRUCTURE.md](docs/PROJECT_STRUCTURE.md)：项目结构速览
