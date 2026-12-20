#!/usr/bin/env node
/**
 * 微信公众号「朝码夕敲」→ VitePress 博客 同步脚本（GitHub Actions 版）
 *
 * 由 .github/workflows/wechat-sync.yml 在 GitHub Actions 里执行：
 *   博客「公众号同步」页点按钮 → repository_dispatch → 本脚本拉合集新文章 → 写入 blog/posts 与配图
 *   → 工作流提交推送并构建部署。
 * 本机定时任务用的是 tools/wechat-sync/sync.mjs，转换规则与状态字段保持一致（两份 state.json 各自维护）。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..', '..');

const CONFIG = {
  accountName: '朝码夕敲',
  biz: 'MzY4OTMwMDMyOA==',
  albumId: '4716022051625598977',
  postsRel: 'blog/posts/日常记录', // 同步来的文章统一放进「日常记录」分类
  imagesRel: 'blog/public/images/posts',
  tags: ['公众号'],
  stateFile: path.join(__dirname, 'state.json')
};

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log('[wechat-sync]', ...a);

// ===== 文本工具 =====
function decodeEntities(s) {
  if (!s) return '';
  return s.replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z]+);/g, (m, e) => {
    if (e[0] === '#') {
      const cp = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : m;
    }
    const map = {
      nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'",
      mdash: '—', ndash: '–', hellip: '…', ldquo: '“', rdquo: '”',
      lsquo: '‘', rsquo: '’', middot: '·', copy: '©', reg: '®', times: '×', divide: '÷'
    };
    return map[e] !== undefined ? map[e] : m;
  });
}

/** 解码 JS 单/双引号字符串字面量内部的转义（不含两端引号） */
function decodeJsString(raw) {
  if (!raw) return '';
  const unescaped = raw
    .replace(/\\x([0-9a-fA-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/\\n/g, '\n')
    .replace(/\\r/g, '\r')
    .replace(/\\t/g, '\t')
    .replace(/\\(['"\\/])/g, '$1');
  return decodeEntities(unescaped);
}

function dateInShanghai(sec) {
  return new Date(sec * 1000).toLocaleDateString('en-CA', { timeZone: 'Asia/Shanghai' });
}

// ===== 网络 =====
async function fetchText(url, tries = 3) {
  let lastErr = null;
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': UA, 'Accept-Language': 'zh-CN,zh;q=0.9' },
        signal: AbortSignal.timeout(60000)
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.text();
    } catch (e) {
      lastErr = e;
      if (i < tries - 1) await sleep(1500 * (i + 1));
    }
  }
  throw lastErr || new Error('fetch 失败');
}

async function fetchBuffer(url, tries = 3) {
  let lastErr = null;
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': UA, Referer: 'https://mp.weixin.qq.com/' },
        signal: AbortSignal.timeout(60000)
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const type = (res.headers.get('content-type') || '').toLowerCase();
      return { buf: Buffer.from(await res.arrayBuffer()), type };
    } catch (e) {
      lastErr = e;
      if (i < tries - 1) await sleep(1200 * (i + 1));
    }
  }
  throw lastErr || new Error('fetch 失败');
}

// ===== 合集列表 =====
async function fetchAlbumAll() {
  const map = new Map();
  let begin = null;
  for (let page = 0; page < 20; page++) {
    const u = new URL('https://mp.weixin.qq.com/mp/appmsgalbum');
    u.searchParams.set('action', 'getalbum');
    u.searchParams.set('__biz', CONFIG.biz);
    u.searchParams.set('album_id', CONFIG.albumId);
    u.searchParams.set('count', '20');
    u.searchParams.set('f', 'json');
    if (begin) {
      u.searchParams.set('begin_msgid', begin.msgid);
      u.searchParams.set('begin_itemidx', begin.itemidx);
    }
    const txt = await fetchText(u.toString());
    let j;
    try {
      j = JSON.parse(txt);
    } catch {
      throw new Error(`合集接口返回非 JSON（可能被风控）：${txt.slice(0, 120)}`);
    }
    const g = j.getalbum_resp || {};
    const list = Array.isArray(g.article_list) ? g.article_list : [];
    let added = 0;
    for (const a of list) {
      const id = String(a.msgid);
      if (!map.has(id)) {
        map.set(id, a);
        added++;
      }
    }
    if (String(g.continue_flag) !== '1' || !list.length || added === 0) break;
    const last = list[list.length - 1];
    begin = { msgid: last.msgid, itemidx: last.itemidx };
    await sleep(700);
  }
  return [...map.values()].sort((a, b) => +a.create_time - +b.create_time);
}

// ===== HTML 解析（轻量） =====
const VOID_TAGS = new Set([
  'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr', 'mp-style-type'
]);

function parseAttrs(s) {
  const attrs = {};
  const re = /([a-zA-Z0-9_:\-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let m;
  while ((m = re.exec(s))) {
    if (m[1] === '/' || m[1] === '') continue;
    attrs[m[1].toLowerCase()] = decodeEntities(m[2] ?? m[3] ?? m[4] ?? '');
  }
  return attrs;
}

function parseHtml(html) {
  const root = { type: 'element', tag: '#root', attrs: {}, children: [] };
  const stack = [root];
  const pushText = (t) => {
    if (!t) return;
    const text = decodeEntities(t);
    if (text) stack[stack.length - 1].children.push({ type: 'text', text });
  };
  let i = 0;
  while (i < html.length) {
    const lt = html.indexOf('<', i);
    if (lt < 0) {
      pushText(html.slice(i));
      break;
    }
    if (lt > i) pushText(html.slice(i, lt));
    if (html.startsWith('<!--', lt)) {
      const end = html.indexOf('-->', lt + 4);
      i = end < 0 ? html.length : end + 3;
      continue;
    }
    const gt = html.indexOf('>', lt);
    if (gt < 0) break;
    const raw = html.slice(lt + 1, gt);
    i = gt + 1;
    if (!raw || raw[0] === '!' || raw[0] === '?') continue;
    if (raw[0] === '/') {
      const name = raw.slice(1).trim().toLowerCase();
      for (let k = stack.length - 1; k >= 1; k--) {
        if (stack[k].tag === name) {
          stack.length = k;
          break;
        }
      }
      continue;
    }
    const m = raw.match(/^([a-zA-Z0-9-]+)([\s\S]*)$/);
    if (!m) continue;
    const tag = m[1].toLowerCase();
    const attrs = parseAttrs(m[2]);
    const selfClose = /\/\s*$/.test(raw) || VOID_TAGS.has(tag);
    const node = { type: 'element', tag, attrs, children: [] };
    stack[stack.length - 1].children.push(node);
    if (tag === 'script' || tag === 'style' || tag === 'sc-clipboard') {
      const closeRe = new RegExp(`</${tag}\\s*>`, 'i');
      const cm = closeRe.exec(html.slice(i));
      i = cm ? i + cm.index + cm[0].length : html.length;
      continue;
    }
    if (!selfClose) stack.push(node);
  }
  return root;
}

function extractContent(html) {
  const m = html.match(/<([a-zA-Z0-9]+)\b[^>]*\bid=["']js_content["'][^>]*>/);
  if (!m) return null;
  const tagName = m[1].toLowerCase();
  const start = m.index + m[0].length;
  const re = new RegExp(`</?${tagName}\\b[^>]*>`, 'g');
  re.lastIndex = start;
  let depth = 1;
  let t;
  while ((t = re.exec(html))) {
    if (t[0].startsWith('</')) depth--;
    else depth++;
    if (depth === 0) return html.slice(start, t.index);
  }
  return null;
}

// ===== HTML → Markdown =====
const BLOCK_TAGS = new Set([
  'section', 'p', 'div', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol', 'li',
  'blockquote', 'pre', 'table', 'figure', 'figcaption', 'hr', 'header', 'footer', 'article', 'aside', 'main'
]);

function escapeInlineText(text) {
  return text
    .replace(/[\u200b-\u200d\ufeff]/g, '')
    .replace(/\u00a0/g, ' ')
    .replace(/<(?=[A-Za-z/!?])/g, '&lt;');
}

function textContent(node) {
  if (node.type === 'text') return node.text;
  if (node.tag === 'br') return '\n';
  return (node.children || []).map(textContent).join('');
}

function renderInline(node, ctx) {
  if (node.type === 'text') return escapeInlineText(node.text);
  const inner = () => (node.children || []).map((c) => renderInline(c, ctx)).join('');
  switch (node.tag) {
    case 'br':
      return '\n';
    case 'img':
      return imageToken(node, ctx);
    case 'strong':
    case 'b': {
      if (ctx.bold) return inner(); // 避免嵌套 ** 叠成 ****
      ctx.bold = 1;
      let t;
      try {
        t = inner();
      } finally {
        ctx.bold = 0;
      }
      const m = t.match(/^(\s*)([\s\S]*?)(\s*)$/);
      // 纯符号（如分隔用的加粗「·」）不加粗，避免 **·** 噪声
      if (!m[2] || !/[\p{L}\p{N}]/u.test(m[2])) return t;
      return `${m[1]}**${m[2]}**${m[3]}`;
    }
    case 'em':
    case 'i': {
      if (ctx.italic) return inner();
      ctx.italic = 1;
      let t;
      try {
        t = inner();
      } finally {
        ctx.italic = 0;
      }
      const m = t.match(/^(\s*)([\s\S]*?)(\s*)$/);
      if (!m[2] || !/[\p{L}\p{N}]/u.test(m[2])) return t;
      return `${m[1]}*${m[2]}*${m[3]}`;
    }
    case 'code': {
      const t = (node.children || []).map(textContent).join('').replace(/\n/g, ' ');
      return t ? '`' + t + '`' : '';
    }
    case 'a': {
      const href = (node.attrs && node.attrs.href) || '';
      const t = inner().trim();
      if (!t || !/^https?:\/\//i.test(href)) return inner();
      return `[${t}](${href})`;
    }
    case 'u':
    case 'ins':
    case 'font':
    case 'sub':
    case 'sup':
    case 'small':
    case 'mark':
    case 'label':
      return inner();
    case 'span': {
      // 公众号编辑器会把加粗/下划线写成行内 style；只识别加粗，其他样式忽略
      const style = `${(node.attrs && node.attrs.style) || ''} ${(node.attrs && node.attrs.textstyle) || ''}`;
      const wantBold = !ctx.bold && /font-weight\s*:\s*(bold|[6-9]00)/i.test(style);
      if (!wantBold) return inner();
      ctx.bold = 1;
      let t;
      try {
        t = inner();
      } finally {
        ctx.bold = 0;
      }
      const m = t.match(/^(\s*)([\s\S]*?)(\s*)$/);
      if (m[2] && /[\p{L}\p{N}]/u.test(m[2])) return `${m[1]}**${m[2]}**${m[3]}`;
      return t;
    }
    default:
      return inner();
  }
}

function imageToken(node, ctx) {
  const attrs = node.attrs || {};
  let src = attrs['data-src'] || attrs.src || '';
  src = String(src).trim();
  if (!src || src.startsWith('data:')) return '';
  if (src.startsWith('//')) src = 'https:' + src;
  if (!/^https?:\/\//i.test(src)) return '';
  const alt = (attrs.alt || '').trim();
  ctx.images.push({ src, alt });
  return `\u0000IMG${ctx.images.length - 1}\u0000`;
}

function normalizeParagraph(s) {
  let t = s.replace(/\u00a0/g, ' ').replace(/[\u200b-\u200d\ufeff]/g, '');
  t = t
    .split('\n')
    .map((l) => l.replace(/[ \t]{2,}/g, ' ').trim())
    .join('\n')
    .replace(/\n{2,}/g, '\n')
    .trim();
  if (!t) return '';
  // 段内单换行 → 硬换行
  t = t.replace(/([^\n])\n(?=[^\n])/g, '$1\\\n');
  // 避免段首被当成 Markdown 块语法
  t = t.replace(/^(#{1,6}\s|>|[-+*]\s|\d+[.)]\s)/, (m) => '\\' + m);
  return t;
}

function renderBlocks(children, ctx) {
  const out = [];
  let buf = '';
  const flush = () => {
    const p = normalizeParagraph(buf);
    if (p) out.push(p);
    buf = '';
  };
  for (const ch of children || []) {
    if (ch.type === 'text') {
      buf += escapeInlineText(ch.text);
    } else if (BLOCK_TAGS.has(ch.tag)) {
      flush();
      out.push(...renderBlock(ch, ctx));
    } else {
      buf += renderInline(ch, ctx);
    }
  }
  flush();
  return out.filter(Boolean);
}

function renderBlock(el, ctx) {
  const tag = el.tag;
  if (/^h[1-6]$/.test(tag)) {
    const level = Math.min(6, Number(tag[1]) + 1); // 文章页已有 # 标题，正文标题降一级
    const text = (el.children || [])
      .map((c) => renderInline(c, ctx))
      .join('')
      .replace(/\s*\n\s*/g, ' ')
      .trim();
    return text ? [`${'#'.repeat(level)} ${text}`] : [];
  }
  if (tag === 'hr') return ['***'];
  if (tag === 'pre') {
    let lang = (el.attrs && (el.attrs['data-lang'] || '')) || '';
    if (!lang) {
      const cls = (el.attrs && el.attrs.class) || '';
      const m = cls.match(/language-([a-z0-9+#-]+)/i);
      if (m) lang = m[1];
    }
    if (!lang) {
      const codeEl = (el.children || []).find((c) => c.type === 'element' && c.tag === 'code');
      const m = codeEl && ((codeEl.attrs.class || '').match(/language-([a-z0-9+#-]+)/i) || []);
      if (m[1]) lang = m[1];
    }
    // 公众号代码块：<pre data-lang="cpp"><code>行1</code><code>行2</code>…</pre>，每个 code 是一行
    const preKids = el.children || [];
    const codeKids = preKids.filter((c) => c.type === 'element' && c.tag === 'code');
    const strayText = preKids.some((c) => c.type === 'text' && c.text.trim());
    const code =
      (codeKids.length > 0 && codeKids.length === preKids.filter((c) => c.type === 'element').length && !strayText
        ? codeKids.map((c) => textContent(c)).join('\n')
        : preKids.map((c) => textContent(c)).join('')
      )
        .replace(/\r\n?/g, '\n')
        .replace(/\u00a0/g, ' ')
        .replace(/\n+$/, '');
    if (!code.trim()) return [];
    const fence = code.includes('```') ? '~~~' : '```';
    return [`${fence}${lang}\n${code}\n${fence}`];
  }
  if (tag === 'blockquote') {
    const inner = renderBlocks(el.children, ctx);
    if (!inner.length) return [];
    const quoted = inner
      .join('\n>\n')
      .split('\n')
      .map((l) => (l ? '> ' + l : '>'))
      .join('\n');
    return [quoted];
  }
  if (tag === 'ul' || tag === 'ol') {
    const out = [];
    let idx = 0;
    for (const li of el.children || []) {
      if (li.type !== 'element' || li.tag !== 'li') continue;
      idx++;
      const parts = renderBlocks(li.children, ctx);
      if (!parts.length) continue;
      const marker = tag === 'ol' ? `${idx}. ` : '- ';
      const body = parts.join('\n\n').replace(/\n/g, '\n  ');
      out.push(`${marker}${body}`);
    }
    return out.length ? [out.join(tag === 'ol' ? '\n' : '\n')] : [];
  }
  if (tag === 'table') {
    const rows = [];
    const collect = (n) => {
      for (const c of n.children || []) {
        if (c.type !== 'element') continue;
        if (c.tag === 'tr') rows.push(c);
        else collect(c);
      }
    };
    collect(el);
    if (!rows.length) return [];
    const cellText = (cell) =>
      (cell.children || [])
        .map((c) => renderInline(c, ctx))
        .join('')
        .replace(/\s*\n\s*/g, ' ')
        .replace(/\|/g, '\\|')
        .trim();
    const cells = rows.map((tr) =>
      (tr.children || [])
        .filter((c) => c.type === 'element' && (c.tag === 'td' || c.tag === 'th'))
        .map(cellText)
    );
    const cols = Math.max(...cells.map((r) => r.length), 1);
    const line = (r) => '| ' + Array.from({ length: cols }, (_, i) => r[i] || '').join(' | ') + ' |';
    const out = [line(cells[0]), '| ' + Array.from({ length: cols }, () => '---').join(' | ') + ' |'];
    for (let i = 1; i < cells.length; i++) out.push(line(cells[i]));
    return [out.join('\n')];
  }
  // section / p / div / figure 等：含块级子元素则当容器，否则当段落
  const hasBlockChild = (el.children || []).some((c) => c.type === 'element' && BLOCK_TAGS.has(c.tag));
  if (hasBlockChild) return renderBlocks(el.children, ctx);
  const t = normalizeParagraph((el.children || []).map((c) => renderInline(c, ctx)).join(''));
  return t ? [t] : [];
}

// ===== 抓取单篇文章 =====
async function fetchArticle(meta) {
  const url = String(meta.url || '').replace(/^http:/, 'https:');
  if (!url) throw new Error('缺少文章链接');
  // 正文缺失可能是被临时限流（返回空壳/验证页），隔几秒重试几次
  let html = '';
  let contentHtml = null;
  for (let attempt = 0; attempt < 3 && !contentHtml; attempt++) {
    if (attempt > 0) await sleep(4000 * attempt);
    html = await fetchText(url);
    contentHtml = extractContent(html);
  }
  if (!contentHtml) {
    throw new Error(`未找到正文容器 js_content（页面 ${html.length} 字符，可能被风控或文章已删）`);
  }

  const titleRaw =
    (html.match(/<meta\s+property=["']og:title["']\s+content=["']([^"']*)["']/) || [])[1] ||
    (html.match(/var msg_title\s*=\s*'((?:\\'|[^'])*)'/) || [])[1] ||
    meta.title;
  const title = decodeEntities(decodeJsString(titleRaw)).replace(/\s+/g, ' ').trim();

  const ct = Number((html.match(/var\s+ct\s*=\s*"(\d+)"/) || [])[1] || meta.create_time || 0);
  const author = decodeEntities((html.match(/<meta\s+property=["']og:article:author["']\s+content=["']([^"']*)["']/) || [])[1] || '');
  const digest = decodeJsString((html.match(/var msg_desc\s*=\s*htmlDecode\("((?:[^"\\]|\\.)*)"\)/) || [])[1] || '');
  const canonical = decodeEntities(
    (html.match(/<meta\s+property=["']og:url["']\s+content=["']([^"']*)["']/) || [])[1] || url
  );

  const ctx = { images: [] };
  const tree = parseHtml(contentHtml);
  const blocks = renderBlocks(tree.children, ctx);
  return { title, ct, date: dateInShanghai(ct), author, digest, canonical, blocks, images: ctx.images };
}

// ===== 生成 Markdown =====
function makeSlug(msgid, date) {
  return `wx-${date.replace(/-/g, '')}-${String(msgid).slice(-4)}`;
}

function buildMarkdown(a) {
  const tags = CONFIG.tags.map((t) => JSON.stringify(t)).join(', ');
  const lines = ['---', `title: ${JSON.stringify(a.title)}`, `date: ${a.date}`, `tags: [${tags}]`, '---', '', `# ${a.title}`, ''];
  if (!a.blocks.length) {
    lines.push('（公众号原文无正文文字，可能是纯图片消息）', '', '<!-- more -->');
  } else {
    // 摘要 = 「<!-- more -->」之前的内容：取到第一个非小标题段落为止（如「做了什么 + 一句进展」）
    const headingLike = (b) => /^#{1,6}\s/.test(b) || /^\*\*[^*\n]{1,24}\*\*$/.test(b.trim());
    let splitAt = a.blocks.findIndex((b) => !headingLike(b));
    splitAt = splitAt < 0 ? Math.min(1, a.blocks.length) : splitAt + 1;
    lines.push(...a.blocks.slice(0, splitAt).join('\n\n').split('\n'));
    lines.push('', '<!-- more -->');
    if (splitAt < a.blocks.length) lines.push('', ...a.blocks.slice(splitAt).join('\n\n').split('\n'));
  }
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd() + '\n';
}

// ===== 状态文件 =====
function loadState() {
  try {
    const j = JSON.parse(fs.readFileSync(CONFIG.stateFile, 'utf8'));
    if (j && typeof j === 'object' && j.synced && typeof j.synced === 'object') return j;
  } catch {
    /* 首次运行 */
  }
  return { version: 1, synced: {} };
}

function saveState(state) {
  fs.mkdirSync(path.dirname(CONFIG.stateFile), { recursive: true });
  fs.writeFileSync(CONFIG.stateFile, JSON.stringify(state, null, 2) + '\n', 'utf8');
}

function setOutput(kv) {
  const f = process.env.GITHUB_OUTPUT;
  const txt = Object.entries(kv)
    .map(([k, v]) => `${k}=${v}`)
    .join('\n') + '\n';
  if (f) fs.appendFileSync(f, txt, 'utf8');
  else console.log(txt.trim());
}

/** 在 blog/posts 下递归找同名文章（发布页可能把它移进了任意分类文件夹） */
function findExistingPostFile(slug) {
  const target = `${slug}.md`;
  const walk = (dir) => {
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return '';
    }
    for (const e of entries) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) {
        const hit = walk(p);
        if (hit) return hit;
      } else if (e.isFile() && e.name === target) {
        return path.relative(REPO_ROOT, p).split(path.sep).join('/');
      }
    }
    return '';
  };
  return walk(path.join(REPO_ROOT, 'blog', 'posts'));
}

function meta_title(m) {
  return String(m.title || '').replace(/\s+/g, ' ').trim();
}

async function main() {
  const state = loadState();
  const album = await fetchAlbumAll();
  log(`合集共 ${album.length} 篇，已记录 ${Object.keys(state.synced).length} 篇`);

  // 找出未记录的新文章；仓库里已存在同 slug 文件的（状态缺失场景）补记状态即可，不重复生成
  const todo = [];
  let recovered = 0;
  for (const a of album) {
    const id = String(a.msgid);
    if (state.synced[id]) continue;
    const date = dateInShanghai(+a.create_time);
    const slug = makeSlug(id, date);
    const rel = `${CONFIG.postsRel}/${slug}.md`;
    const abs = path.join(REPO_ROOT, rel);
    const existingRel = findExistingPostFile(slug);
    if (existingRel) {
      state.synced[id] = {
        slug,
        path: existingRel,
        title: a.title,
        date,
        recovered: true,
        syncedAt: new Date().toISOString()
      };
      recovered++;
      continue;
    }
    todo.push({ meta: a, id, date, slug, rel, abs });
  }
  if (recovered) saveState(state);
  todo.sort((x, y) => +x.meta.create_time - +y.meta.create_time);

  if (!todo.length) {
    log('没有新文章，无需操作');
    setOutput({ changed: 'false', new_count: '0' });
    return;
  }
  log(`本次待同步 ${todo.length} 篇：${todo.map((t) => t.meta.title).join(' / ')}`);

  const doneList = [];
  const failed = [];
  for (const t of todo) {
    try {
      const a = await fetchArticle(t.meta);
      if (!a.title) a.title = meta_title(t.meta);
      a.date = a.date || t.date;
      const slug = makeSlug(t.id, a.date);
      const rel = `${CONFIG.postsRel}/${slug}.md`;
      const abs = path.join(REPO_ROOT, rel);

      const imgFiles = [];
      const hasTokens = /\u0000IMG\d+\u0000/.test(a.blocks.join('\n'));
      if (hasTokens) {
        const imgDirRel = `${CONFIG.imagesRel}/${slug}`;
        const imgDirAbs = path.join(REPO_ROOT, imgDirRel);
        fs.mkdirSync(imgDirAbs, { recursive: true });
        const rewritten = new Map();
        for (let i = 0; i < a.images.length; i++) {
          const im = a.images[i];
          try {
            const { buf, type } = await fetchBuffer(im.src);
            let ext = 'jpg';
            const q = im.src.match(/wx_fmt=([a-z0-9]+)/i) || im.src.match(/\.(png|jpe?g|gif|webp|bmp)/i);
            if (q) ext = q[1].toLowerCase().replace('jpeg', 'jpg');
            else if (type.includes('png')) ext = 'png';
            else if (type.includes('gif')) ext = 'gif';
            else if (type.includes('webp')) ext = 'webp';
            const fname = `img-${i + 1}.${ext}`;
            fs.writeFileSync(path.join(imgDirAbs, fname), buf);
            imgFiles.push(`${imgDirRel}/${fname}`);
            rewritten.set(i, `/images/posts/${slug}/${fname}`);
          } catch (e) {
            rewritten.set(i, im.src);
            log(`图片下载失败，保留外链 ${im.src.slice(0, 80)}：${e.message}`);
          }
          await sleep(250);
        }
        a.blocks = a.blocks.map((b) =>
          b.replace(/\u0000IMG(\d+)\u0000/g, (_, n) => {
            const i = Number(n);
            const src = rewritten.get(i) || a.images[i].src;
            return `![${a.images[i].alt || ''}](${src})`;
          })
        );
      } else {
        a.blocks = a.blocks.map((b) =>
          b.replace(/\u0000IMG(\d+)\u0000/g, (_, n) => {
            const i = Number(n);
            return `![${a.images[i].alt || ''}](${a.images[i].src})`;
          })
        );
      }

      const md = buildMarkdown(a);
      fs.mkdirSync(path.dirname(abs), { recursive: true });
      fs.writeFileSync(abs, md, 'utf8');
      log(`已生成 ${rel}（${md.length} 字符，图片 ${imgFiles.length}）`);
      doneList.push({ ...t, slug, rel, article: a });
      await sleep(900);
    } catch (e) {
      failed.push({ title: t.meta.title, id: t.id, err: e.message });
      log(`抓取失败 ${t.meta.title}：${e.message}`);
    }
  }

  if (!doneList.length) {
    log(`没有成功生成的文章（失败 ${failed.length} 篇）`);
    setOutput({ changed: 'false', new_count: '0' });
    process.exitCode = 1;
    return;
  }

  for (const d of doneList) {
    const a = d.article;
    state.synced[d.id] = {
      slug: d.slug,
      path: d.rel,
      title: a.title,
      date: a.date,
      url: a.canonical,
      sourceUrl: String(d.meta.url || '').replace(/^http:/, 'https:'),
      syncedAt: new Date().toISOString()
    };
  }
  state.lastCiSync = new Date().toISOString();
  saveState(state);

  setOutput({ changed: 'true', new_count: String(doneList.length) });
  for (const d of doneList) {
    const urlPath = '/' + d.rel.replace(/^blog\//, '').replace(/\.md$/, '');
    log(`文章：${urlPath}  ←  ${d.article.title}`);
  }
  if (failed.length) {
    log(`注意：另有 ${failed.length} 篇抓取失败（下次再试）：${failed.map((f) => f.title).join(' / ')}`);
  }
}

main().catch((e) => {
  console.error('[wechat-sync] 出错：', e.message || e);
  process.exitCode = 1;
});
