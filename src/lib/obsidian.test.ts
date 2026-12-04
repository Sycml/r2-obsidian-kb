import { describe, expect, it } from "vitest";
import { extractFrontmatter, renderObsidianNote } from "./obsidian";
import type { VaultFileEntry } from "../types";

const mockFiles: VaultFileEntry[] = [
  {
    key: "欢迎使用.md",
    name: "欢迎使用.md",
    basename: "欢迎使用",
    ext: "md",
    size: 512,
    etag: "1",
    uploaded: "2026-11-25T00:00:00Z",
    isNote: true,
  },
  {
    key: "技术/Cloudflare R2.md",
    name: "Cloudflare R2.md",
    basename: "Cloudflare R2",
    ext: "md",
    size: 1024,
    etag: "2",
    uploaded: "2026-11-25T00:00:00Z",
    isNote: true,
  },
  {
    key: "附件/architecture.svg",
    name: "architecture.svg",
    basename: "architecture",
    ext: "svg",
    size: 2048,
    etag: "3",
    uploaded: "2026-11-25T00:00:00Z",
    isNote: false,
  },
];

describe("Obsidian Markdown pipeline", () => {
  it("extracts YAML frontmatter metadata and strips it from body", () => {
    const md = `---
title: 我的测试笔记
tags:
  - obsidian
  - "#cloudflare"
aliases: [测试, Demo]
updated: 2026-11-25
---

正文内容`;

    const { frontmatter, body } = extractFrontmatter(md);
    expect(frontmatter.title).toBe("我的测试笔记");
    expect(frontmatter.tags).toEqual(["obsidian", "cloudflare"]);
    expect(frontmatter.aliases).toEqual(["测试", "Demo"]);
    expect(frontmatter.properties).toEqual([{ key: "updated", value: "2026-11-25" }]);
    expect(body.trim()).toBe("正文内容");
  });

  it("resolves Obsidian wikilinks with shortest path, aliases, headings, and unresolved states", () => {
    const md = [
      "查看 [[Cloudflare R2]] 与 [[Cloudflare R2#部署步骤|快速部署]]",
      "以及不存在的 [[尚待补充]]",
    ].join("\n\n");

    const parsed = renderObsidianNote(md, "欢迎使用.md", mockFiles);
    expect(parsed.html).toContain('data-note-key="技术/Cloudflare R2.md"');
    expect(parsed.html).toContain('data-note-heading="部署步骤"');
    expect(parsed.html).toContain(">快速部署</a>");
    expect(parsed.html).toContain('class="obs-wikilink is-unresolved"');
  });

  it("resolves Obsidian image embeds with width constraints and standard relative images", () => {
    const md = `![[architecture.svg|480]]\n\n![架构图](附件/architecture.svg)`;
    const parsed = renderObsidianNote(md, "欢迎使用.md", mockFiles);

    expect(parsed.html).toContain('/api/asset?key=%E9%99%84%E4%BB%B6%2Farchitecture.svg');
    expect(parsed.html).toContain("max-width:480px");
  });

  it("renders standard and foldable Obsidian callouts", () => {
    const md = `> [!tip]+ 实用技巧
> 同步到 R2 后无需重新构建

> [!warning]- 注意事项
> 记得设置 ACCESS_PASSWORD`;

    const parsed = renderObsidianNote(md, "欢迎使用.md", mockFiles);
    expect(parsed.html).toContain('class="callout callout-tip"');
    expect(parsed.html).toContain("<details");
    expect(parsed.html).toContain("open");
    expect(parsed.html).toContain("实用技巧");
    expect(parsed.html).toContain('class="callout callout-warning"');
    expect(parsed.html).toContain("注意事项");
  });

  it("does not corrupt wikilinks or highlights inside code blocks", () => {
    const md = "行内 `[[不该解析]]` 与 `==不高亮==`\n\n```md\n[[代码块内双链]]\n==代码块内高亮==\n```";
    const parsed = renderObsidianNote(md, "欢迎使用.md", mockFiles);

    expect(parsed.html).not.toContain("obs-wikilink");
    expect(parsed.html).not.toContain("obs-mark");
    expect(parsed.html).toContain("[[代码块内双链]]");
  });

  it("generates Chinese-friendly unique heading anchors for TOC", () => {
    const md = `# 概览\n## 安装步骤\n## 安装步骤\n### 细节说明`;
    const parsed = renderObsidianNote(md, "欢迎使用.md", mockFiles);

    expect(parsed.toc).toEqual([
      { id: "概览", text: "概览", depth: 1 },
      { id: "安装步骤", text: "安装步骤", depth: 2 },
      { id: "安装步骤-1", text: "安装步骤", depth: 2 },
      { id: "细节说明", text: "细节说明", depth: 3 },
    ]);
  });

  it("sanitizes malicious HTML/XSS payloads", () => {
    const md = `正常内容 <script>alert(1)</script> <img src=x onerror="alert(2)"> <iframe src="https://evil.example"></iframe> [xss](javascript:alert(1))`;
    const parsed = renderObsidianNote(md, "欢迎使用.md", mockFiles);

    expect(parsed.html).not.toContain("<script");
    expect(parsed.html).not.toContain("onerror");
    expect(parsed.html).not.toContain("https://evil.example");
    expect(parsed.html).not.toContain("javascript:");
  });

  it("resolves standard Markdown relative and vault note links with headings", () => {
    const vaultFiles: VaultFileEntry[] = [
      ...mockFiles,
      {
        key: "VLA/LeRobot-SmolVLA-finetuning-notes.md",
        name: "LeRobot-SmolVLA-finetuning-notes.md",
        basename: "LeRobot-SmolVLA-finetuning-notes",
        ext: "md",
        size: 1024,
        etag: "4",
        uploaded: "2026-11-26T00:00:00Z",
        isNote: true,
      },
      {
        key: "LLM/notes.md",
        name: "notes.md",
        basename: "notes",
        ext: "md",
        size: 512,
        etag: "5",
        uploaded: "2026-11-26T00:00:00Z",
        isNote: true,
      },
    ];

    const md = [
      "[LeRobot-SmolVLA-finetuning-notes](../VLA/LeRobot-SmolVLA-finetuning-notes.md)",
      "[带锚点](../VLA/LeRobot-SmolVLA-finetuning-notes.md#Training%20Setup)",
      "[URL编码中文](../%E6%8A%80%E6%9C%AF/Cloudflare%20R2.md#%E9%83%A8%E7%BD%B2%E6%AD%A5%E9%AA%A4)",
      "[同页锚点](#本地章节)",
      "[附件](../附件/architecture.svg)",
      "[外链](https://example.com/docs)",
      "[缺失](../VLA/not-found.md)",
    ].join("\n\n");

    const parsed = renderObsidianNote(md, "LLM/notes.md", vaultFiles);

    expect(parsed.html).toContain(
      'href="?note=VLA%2FLeRobot-SmolVLA-finetuning-notes.md" class="obs-wikilink" data-note-key="VLA/LeRobot-SmolVLA-finetuning-notes.md"'
    );
    expect(parsed.html).toContain(
      'href="?note=VLA%2FLeRobot-SmolVLA-finetuning-notes.md#training-setup" class="obs-wikilink" data-note-key="VLA/LeRobot-SmolVLA-finetuning-notes.md" data-note-heading="training-setup"'
    );
    expect(parsed.html).toContain('data-note-key="技术/Cloudflare R2.md"');
    expect(parsed.html).toContain('data-note-heading="部署步骤"');
    expect(parsed.html).toContain(
      'href="#本地章节" class="obs-wikilink" data-note-key="LLM/notes.md" data-note-heading="本地章节"'
    );
    expect(parsed.html).toContain(
      'href="/api/asset?key=%E9%99%84%E4%BB%B6%2Farchitecture.svg"'
    );
    expect(parsed.html).toContain(
      'href="https://example.com/docs" target="_blank" rel="noopener noreferrer"'
    );
    expect(parsed.html).toContain('class="obs-wikilink is-unresolved"');
  });

  it("renders HTML links, wikilinks, and embeds as in-app preview jumps and sandboxed cards", () => {
    const vaultFiles: VaultFileEntry[] = [
      ...mockFiles,
      {
        key: "附件/demo.html",
        name: "demo.html",
        basename: "demo",
        ext: "html",
        size: 4096,
        etag: "html-1",
        uploaded: "2026-12-01T00:00:00Z",
        isNote: false,
      },
      {
        key: "附件/legacy.htm",
        name: "legacy.htm",
        basename: "legacy",
        ext: "htm",
        size: 1024,
        etag: "html-2",
        uploaded: "2026-12-01T00:00:00Z",
        isNote: false,
      },
    ];

    const md = [
      "[打开交互演示](../附件/demo.html)",
      "[[demo.html|波形演示]]",
      "[[legacy.htm]]",
      "![[demo.html|560]]",
      "![[demo.html|自定义预览标题]]",
    ].join("\n\n");

    const parsed = renderObsidianNote(md, "技术/Cloudflare R2.md", vaultFiles);

    expect(parsed.html).toContain('data-html-key="附件/demo.html"');
    expect(parsed.html).toContain('data-html-key="附件/legacy.htm"');
    expect(parsed.html).toContain('class="obs-wikilink obs-html-link"');
    expect(parsed.html).toContain("preview=%E9%99%84%E4%BB%B6%2Fdemo.html");
    expect(parsed.html).toContain("note=%E6%8A%80%E6%9C%AF%2FCloudflare+R2.md");
    expect(parsed.html).toContain('class="obs-embed obs-embed-html"');
    expect(parsed.html).toContain("全屏预览");
    expect(parsed.html).toContain("自定义预览标题");
    expect(parsed.html).toContain("height:560px");
    expect(parsed.html).toContain(
      'sandbox="allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox allow-downloads"'
    );
  });

  it("strips dangerous sandbox tokens like allow-same-origin from raw iframes", () => {
    const md =
      '<iframe src="/api/asset?key=demo.html" sandbox="allow-scripts allow-same-origin allow-top-navigation"></iframe>';
    const parsed = renderObsidianNote(md, "欢迎使用.md", mockFiles);

    expect(parsed.html).toContain('sandbox="allow-scripts"');
    expect(parsed.html).not.toContain("allow-same-origin");
    expect(parsed.html).not.toContain("allow-top-navigation");
  });

  it("renders standard Markdown ![](path.html) embeds as sandboxed HTML preview cards", () => {
    const vaultFiles: VaultFileEntry[] = [
      ...mockFiles,
      {
        key: "算法/support/leetcode_72_dp.html",
        name: "leetcode_72_dp.html",
        basename: "leetcode_72_dp",
        ext: "html",
        size: 8192,
        etag: "dp-1",
        uploaded: "2026-12-03T00:00:00Z",
        isNote: false,
      },
    ];

    const md = [
      "网页演示：![](support/leetcode_72_dp.html)",
      "![编辑距离 DP 演示](support/leetcode_72_dp.html)",
      "![600](support/leetcode_72_dp.html)",
      "![](support/missing_demo.html)",
    ].join("\n\n");

    const parsed = renderObsidianNote(md, "算法/编辑距离.md", vaultFiles);

    expect(parsed.html).not.toContain("<img");
    expect(parsed.html).toContain('class="obs-embed obs-embed-html"');
    expect(parsed.html).toContain('data-html-key="算法/support/leetcode_72_dp.html"');
    expect(parsed.html).toContain("leetcode_72_dp.html");
    expect(parsed.html).toContain("编辑距离 DP 演示");
    expect(parsed.html).toContain("height:600px");
    expect(parsed.html).toContain(
      'src="/api/asset?key=%E7%AE%97%E6%B3%95%2Fsupport%2Fleetcode_72_dp.html"'
    );
    expect(parsed.html).toContain('class="obs-embed-missing"');
    expect(parsed.html).toContain("未找到附件：support/missing_demo.html");
  });
});

