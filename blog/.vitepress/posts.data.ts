import { createContentLoader } from 'vitepress'

// 文章数据加载器：递归扫描 posts/**/*.md（支持子文件夹分类），提取 frontmatter 与摘要
// 文章列表页 blog/posts/index.md 依赖此数据
// 注意：draft: true 的草稿不展示（页面本身也在 config.mts 里被 srcExclude 排除）
export default createContentLoader('posts/**/*.md', {
  excerpt: true,
  transform(data) {
    return data
      .filter(
        (post) =>
          post.url !== '/posts/' &&
          post.frontmatter.layout !== 'page' &&
          post.frontmatter.draft !== true &&
          post.frontmatter.draft !== 'true'
      )
      .sort((a, b) => {
        const ta = +new Date(a.frontmatter.date as string) || 0
        const tb = +new Date(b.frontmatter.date as string) || 0
        return tb - ta
      })
  }
})
