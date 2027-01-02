---
title: "数学公式怎么写：本站 LaTeX 语法速查与避坑"
date: 2027-01-02
tags: [LaTeX, 数学公式, 写作指南]
---

# 数学公式怎么写：本站 LaTeX 语法速查与避坑

在博客里写数学公式只要记住两种定界符：行内 `$...$`，块级 `$$...$$`，公式本身用 LaTeX 语法。这篇把本站能用的常用写法、可以直接抄的模板，以及最容易翻车的几处一次讲清。

<!-- more -->

## 本站的公式是怎么渲染的

- **发布页实时预览**：内置 KaTeX，写的时候右侧立刻出公式；语法写错会在预览里用红框显示原源码，鼠标悬停能看到报错原因。
- **正式文章页**：构建时由 MathJax 把公式渲染成 SVG 输出，跟随正文的暗色配色。
- 两边都只认 `$...$` 和 `$$...$$` 两种写法。日常用到的绝大多数 LaTeX 命令两边通用，本文的示例在两边都能正常显示。

## 一、行内公式与块级公式

### 行内公式：`$...$`

夹在正文里的公式用一对美元符包起来，例如质能方程 $E = mc^2$ 就写在句子中间。

```md
质能方程 $E = mc^2$ 就写在句子中间。
```

两条硬规则：

- 开头的 `$` 后面不能紧跟空格，结尾的 `$` 前面不能有空格。`$ E = mc^2 $` 不会渲染，要写成 `$E = mc^2$`。
- 行内公式不能跨行；要跨行的内容用块级公式。

要写真正的美元金额时用 `\$` 转义，例如价格 \$5 和 \$10。

### 块级公式：`$$...$$`

独占一段的公式用一对 `$$` 包住，可以跨多行。前后各空一行的写法最稳：

```md
$$
\int_a^b f(x)\,dx = F(b) - F(a)
$$
```

渲染效果：

$$
\int_a^b f(x)\,dx = F(b) - F(a)
$$

单行也可以，比如 `$$(a+b)^2 = a^2 + 2ab + b^2$$`，但多行公式建议让 `$$` 独占一行开头和结尾。不要把 `$$` 夹在正文句子中间。

## 二、正文里的简单上标：`^...^`

网络、存储这类笔记经常要写 10^6^、2^30^ 这样的上标，可以不为它开一段公式，直接在正文里用 Typora 风格的 `^...^`：

```md
1 Mbps = 10^6^ bit/s
1 GiB = 2^30^ B
面积单位：km^2^
```

渲染效果：1 Mbps = 10^6^ bit/s，1 GiB = 2^30^ B，面积单位：km^2^。

两条规则：

- 两个 `^` 之间不能有空格，`10^6 ^` 不生效。
- 只适合塞简短内容（数字、字母、符号）。像 $x^{n+1}$ 这种带运算符的指数，还是用公式写。

发布页预览和正式文章页都支持这种写法。

## 三、常用语法速查

### 上下标与分数

| 想要的效果 | 写法 |
| --- | --- |
| $x^2$ | `x^2` |
| $x^{n+1}$ | `x^{n+1}` |
| $a_{i,j}$ | `a_{i,j}` |
| $\frac{a}{b}$ | `\frac{a}{b}` |
| $\dfrac{a}{b}$（块级大号分数） | `\dfrac{a}{b}` |
| $\sqrt{x}$、$\sqrt[n]{x}$ | `\sqrt{x}`、`\sqrt[n]{x}` |

上下标超过一个字符就要用花括号：`x^{10}` 才是 $x^{10}$，而 `x^10` 只会把 1 当成上标，渲染成 $x^10$。

### 希腊字母

| 字母 | 写法 | 字母 | 写法 |
| --- | --- | --- | --- |
| $\alpha$ | `\alpha` | $\beta$ | `\beta` |
| $\gamma$ | `\gamma` | $\delta$ | `\delta` |
| $\epsilon$ | `\epsilon` | $\varepsilon$ | `\varepsilon` |
| $\theta$ | `\theta` | $\lambda$ | `\lambda` |
| $\mu$ | `\mu` | $\pi$ | `\pi` |
| $\sigma$ | `\sigma` | $\phi$ | `\phi` |
| $\omega$ | `\omega` | $\Omega$ | `\Omega` |
| $\Delta$ | `\Delta` | $\Sigma$ | `\Sigma` |

### 运算符、比较与箭头

| 想要的效果 | 写法 |
| --- | --- |
| $\times$、$\div$、$\pm$、$\cdot$ | `\times`、`\div`、`\pm`、`\cdot` |
| $a \le b$、$a \ge b$、$a \ne b$ | `\le`、`\ge`、`\ne` |
| $a \approx b$、$a \equiv b$、$a \propto b$ | `\approx`、`\equiv`、`\propto` |
| $\infty$、$\partial$、$\nabla$、$\forall$、$\exists$ | `\infty`、`\partial`、`\nabla`、`\forall`、`\exists` |
| $x \in A$、$A \cup B$、$A \cap B$、$A \subseteq B$ | `\in`、`\cup`、`\cap`、`\subseteq` |
| $f \to 0$、$A \Rightarrow B$、$A \Leftrightarrow B$ | `\to`、`\Rightarrow`、`\Leftrightarrow` |

### 求和、连乘、积分、极限

$$
\sum_{k=1}^{n} k = \frac{n(n+1)}{2}, \qquad
\prod_{k=1}^{n} k = n!, \qquad
\int_a^b f(x)\,dx, \qquad
\lim_{n \to \infty} \frac{1}{n} = 0
$$

写法分别是 `\sum_{k=1}^{n}`、`\prod_{k=1}^{n}`、`\int_a^b`、`\lim_{n \to \infty}`。行内模式下上下限会放到符号右侧，块级模式下才会顶在符号上下。

### 括号自伸缩、文字、间隔

| 想要的效果 | 写法 |
| --- | --- |
| $\left( \frac{a}{b} \right)$ | `\left( \frac{a}{b} \right)` |
| $\left[ x \right]$、$\left\{ x \right\}$ | `\left[ x \right]`、`\left\{ x \right\}` |
| $\text{当 } x > 0$ | `\text{当 } x > 0` |
| $a\,b$、$a\;b$、$a \quad b$ | `\,`、`\;`、`\quad` |

公式里要写中文或说明文字，一律用 `\text{...}` 包住。直接写中文会被当成数学变量，变成斜体而且字距奇怪。

### 向量、帽子与字体

| 想要的效果 | 写法 |
| --- | --- |
| $\vec{v}$ | `\vec{v}` |
| $\hat{x}$、$\bar{x}$、$\dot{x}$ | `\hat{x}`、`\bar{x}`、`\dot{x}` |
| $\mathbf{A}$ | `\mathbf{A}` |
| $\mathbb{R}$ | `\mathbb{R}` |

## 四、块级排版：矩阵、分段函数、多行对齐

### 矩阵

圆括号矩阵用 `pmatrix`，方括号用 `bmatrix`，行列式用 `vmatrix`；行与行用 `\\` 换行，列与列用 `&` 分隔：

$$
A = \begin{pmatrix} a & b \\ c & d \end{pmatrix}, \qquad
B = \begin{bmatrix} 1 & 2 & 3 \\ 4 & 5 & 6 \end{bmatrix}, \qquad
\det A = \begin{vmatrix} a & b \\ c & d \end{vmatrix} = ad - bc
$$

写法：

```latex
$$
A = \begin{pmatrix} a & b \\ c & d \end{pmatrix}
$$
```

### 分段函数（cases）

$$
|x| = \begin{cases}
x, & x \ge 0 \\
-x, & x < 0
\end{cases}
$$

`&` 后面放条件，`\\` 换行：

```latex
$$
|x| = \begin{cases}
x, & x \ge 0 \\
-x, & x < 0
\end{cases}
$$
```

### 多行对齐（aligned）

等号对齐的推导用 `aligned`，在想要对齐的位置前写 `&`：

$$
\begin{aligned}
(a+b)^2 &= a^2 + 2ab + b^2 \\
(a-b)^2 &= a^2 - 2ab + b^2
\end{aligned}
$$

```latex
$$
\begin{aligned}
(a+b)^2 &= a^2 + 2ab + b^2 \\
(a-b)^2 &= a^2 - 2ab + b^2
\end{aligned}
$$
```

## 五、可以直接抄的公式模板

### 一元二次方程求根公式

```latex
$$
x = \frac{-b \pm \sqrt{b^2 - 4ac}}{2a}
$$
```

$$
x = \frac{-b \pm \sqrt{b^2 - 4ac}}{2a}
$$

### 高斯求和

```latex
$$
\sum_{k=1}^{n} k = \frac{n(n+1)}{2}
$$
```

$$
\sum_{k=1}^{n} k = \frac{n(n+1)}{2}
$$

### 欧拉恒等式

```latex
$$
e^{i\pi} + 1 = 0
$$
```

$$
e^{i\pi} + 1 = 0
$$

### 贝叶斯公式

```latex
$$
P(A \mid B) = \frac{P(B \mid A)\,P(A)}{P(B)}
$$
```

$$
P(A \mid B) = \frac{P(B \mid A)\,P(A)}{P(B)}
$$

### 泰勒展开

```latex
$$
e^x = \sum_{n=0}^{\infty} \frac{x^n}{n!}
$$
```

$$
e^x = \sum_{n=0}^{\infty} \frac{x^n}{n!}
$$

### 二阶矩阵求逆

```latex
$$
A^{-1} = \frac{1}{ad - bc} \begin{pmatrix} d & -b \\ -c & a \end{pmatrix}
$$
```

$$
A^{-1} = \frac{1}{ad - bc} \begin{pmatrix} d & -b \\ -c & a \end{pmatrix}
$$

### 微积分基本定理

```latex
$$
\int_a^b f'(x)\,dx = f(b) - f(a)
$$
```

$$
\int_a^b f'(x)\,dx = f(b) - f(a)
$$

## 六、最容易翻车的九处

1. **`$` 内侧带空格**：`$ x + 1 $` 不会渲染，写成 `$x + 1$`。
2. **金额没转义**：正文里的美元符号写成 `\$`，否则 `$5 和 $10` 这类文字有被误认成公式起止符的风险。
3. **多字符上下标漏花括号**：`x^10` 会渲染成 $x^10$（只有 1 在上标），要写 `x^{10}`。
4. **块级公式挤在段落里**：`$$` 单独成行、前后空行，别写成「文字`$$`公式`$$`文字」。
5. **换行只写了一个反斜杠**：`aligned`、`cases`、矩阵里的换行是 `\\`，单个 `\` 是命令的前缀。
6. **中文没包 `\text{}`**：`x \ge 0 时` 会变成一串斜体变量，写成 `x \ge 0 \text{ 时}`。
7. **在 Markdown 表格里写竖线**：表格单元格里的 `|x|` 会把表格切列，改用 `\vert x \vert`；表格里也尽量只放行内公式。
8. **公式里混 Markdown 语法**：`$**x**$` 不是加粗，公式内部只认 LaTeX，乘号直接写 `\cdot` 或 `\times`。
9. **预览里出现红框**：多数是命令拼错了（比如把 `\frac` 写成 `\farc`），红框里显示的就是原源码，鼠标悬停能看到报错信息，改对就恢复。

## 七、在发布页里写公式

在发布页正文里直接敲 `$...$` 或 `$$...$$`，右侧预览即时渲染。点「一键发布」后，正式文章页的公式效果和预览一致，只有字体略有差别：预览用 KaTeX，正式页用 MathJax。草稿状态下公式同样能实时预览。

来个混排的例子：当 $x \ge 0$ 时，函数 $f(x) = \sqrt{x}$ 单调递增，且

$$
\frac{d}{dx}\sqrt{x} = \frac{1}{2\sqrt{x}} \qquad (x > 0)
$$

::: tip 速记
行内 `$...$`、块级 `$$...$$`，简单上标 `^6^`，美元金额写 `\$`；开头结尾不留空格，多字符上下标加花括号；换行用 `\\`，对齐用 `&`，中文包进 `\text{}`。
:::
