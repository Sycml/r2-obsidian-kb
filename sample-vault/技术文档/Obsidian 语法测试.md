---
title: Obsidian 语法测试
tags:
  - markdown
  - obsidian/syntax
author: Antigravity
---

本页集中验证各项 Obsidian 特色语法在网页知识库中的渲染效果。你也可以跳回 [[欢迎使用]] 或查看 [[Cloudflare R2 架构说明]]。

## Callout 提示框演示

> [!info] 信息提示（默认展开）
> 支持 Obsidian 标准 Callout 类型，包括 `note`、`tip`、`info`、`warning`、`danger`、`example`、`quote` 等。

> [!example]- 可折叠示例（默认收起，点击展开）
> 你可以把较长的参考资料或补充说明放在 `-` 折叠块里，让手机端阅读更清爽。
> - 支持嵌套列表
> - 支持 ==高亮文字== 与行内 `code`

> [!danger] 危险/错误提示
> 检测到未配置 `ACCESS_PASSWORD` 时，服务端会自动 Fail-Closed 拒绝访问。

## 高亮与内联标签

在正文中可以使用 ==重点高亮语法== 突出关键结论，同时支持内联标签如 #灵感记录 与 #工程实践/边缘计算 。

## 代码块与防误解析

下面代码块里的 `[[不是双链]]` 与 `==不是高亮==` 会被原样保留：

```ts
export async function fetchNote(bucket: R2Bucket, key: string) {
  const object = await bucket.get(key);
  if (!object) return null;
  // [[这里不会被替换成双链]] ==也不会高亮==
  return object.text();
}
```

## 嵌入笔记卡片

![[Cloudflare R2 架构说明]]

## HTML 预览跳转与内嵌演示

支持在笔记中通过标准链接或双链跳转到应用内 HTML 预览页：

- 标准链接：[打开波形交互演示](../附件/r2-interactive-demo.html)
- Obsidian 双链：[[r2-interactive-demo.html|交互式波形演示]]

也可以直接内嵌并在卡片顶部一键进入全屏预览：

![[r2-interactive-demo.html|440]]

## 数学公式（LaTeX / KaTeX）

支持行内公式，例如质能方程 $E = mc^2$、二次求根公式 $x = \frac{-b \pm \sqrt{b^2 - 4ac}}{2a}$ 以及化学方程式 $\ce{2H2 + O2 -> 2H2O}$；同时金额表达如 $5 到 $10 不会被误识别。

块级多行公式与矩阵：

$$
\begin{aligned}
\mathcal{L}(\theta) &= -\frac{1}{N} \sum_{i=1}^{N} \log p_\theta(y_i \mid x_i) \\
\mathbf{A} &= \begin{pmatrix}
\cos\theta & -\sin\theta \\
\sin\theta & \cos\theta
\end{pmatrix}
\end{aligned}
$$

> [!tip] Callout 内的欧拉恒等式
> $$
> e^{i\pi} + 1 = 0
> $$

## 流程图与图表（Mermaid）

使用 `mermaid` 代码块即可自动渲染流程图、时序图、状态图、类图、ER 图等，支持跟随浅色/深色主题与自定义主题色、切换源码、一键复制与放大缩放：

```mermaid
flowchart TD
    A[浏览器打开知识库] --> B{是否已通过鉴权?}
    B -->|否| C[显示口令登录页]
    C --> D[校验 HMAC Session Cookie]
    D --> B
    B -->|是| E[请求 Worker /api/note]
    E --> F[从私有 R2 读取 Markdown]
    F --> G[渲染 Obsidian 语法 / KaTeX / Mermaid]
```

```mermaid
sequenceDiagram
    participant U as 浏览器
    participant W as Cloudflare Worker
    participant R2 as 私有 R2 存储桶
    U->>W: GET /api/note?key=Obsidian语法测试.md
    W->>R2: bucket.get(key)
    R2-->>W: Markdown 原文 + ETag
    W-->>U: JSON 响应 (200 / 304)
```

