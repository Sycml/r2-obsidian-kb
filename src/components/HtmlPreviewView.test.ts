import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { VaultFileEntry } from "../types";
import { HtmlPreviewView } from "./HtmlPreviewView";

const sampleHtmlEntry: VaultFileEntry = {
  key: "附件/r2-interactive-demo.html",
  name: "r2-interactive-demo.html",
  basename: "r2-interactive-demo",
  ext: "html",
  size: 2048,
  etag: "etag-demo-html",
  uploaded: "2026-12-01T00:00:00.000Z",
  isNote: false,
};

describe("HtmlPreviewView states", () => {
  it("renders loading state while vault index is not yet loaded", () => {
    const html = renderToStaticMarkup(
      createElement(HtmlPreviewView, {
        htmlKey: sampleHtmlEntry.key,
        fileEntry: null,
        vaultLoaded: false,
        sourceNoteKey: "技术文档/Obsidian 语法测试.md",
        reloadSeq: 0,
        onBack: () => {},
        onReload: () => {},
      })
    );

    expect(html).toContain("正在加载 HTML 预览...");
    expect(html).toContain("附件/r2-interactive-demo.html");
  });

  it("renders missing file error state with back and refresh actions when HTML file does not exist", () => {
    const html = renderToStaticMarkup(
      createElement(HtmlPreviewView, {
        htmlKey: "附件/missing.html",
        fileEntry: null,
        vaultLoaded: true,
        sourceNoteKey: "欢迎使用.md",
        reloadSeq: 0,
        onBack: () => {},
        onReload: () => {},
        onRefreshVault: () => {},
      })
    );

    expect(html).toContain("未找到该 HTML 文件");
    expect(html).toContain("附件/missing.html");
    expect(html).toContain("返回笔记");
    expect(html).toContain("刷新目录");
  });

  it("renders sandboxed preview iframe and toolbar controls with source note return context", () => {
    const html = renderToStaticMarkup(
      createElement(HtmlPreviewView, {
        htmlKey: sampleHtmlEntry.key,
        fileEntry: sampleHtmlEntry,
        vaultLoaded: true,
        sourceNoteKey: "技术文档/Obsidian 语法测试.md",
        reloadSeq: 2,
        onBack: () => {},
        onReload: () => {},
      })
    );

    expect(html).toContain("返回笔记");
    expect(html).toContain("返回「Obsidian 语法测试」");
    expect(html).toContain("r2-interactive-demo.html");
    expect(html).toContain("重新加载");
    expect(html).toContain("新标签页打开");
    expect(html).toContain(
      'href="/api/asset?key=%E9%99%84%E4%BB%B6%2Fr2-interactive-demo.html"'
    );
    expect(html).toContain(
      'src="/api/asset?key=%E9%99%84%E4%BB%B6%2Fr2-interactive-demo.html&amp;v=etag-demo-html&amp;r=2"'
    );
    expect(html).toContain(
      'sandbox="allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox allow-downloads"'
    );
    expect(html).not.toContain("allow-same-origin");
  });

  it("shows return-home label when opened directly without source note context", () => {
    const html = renderToStaticMarkup(
      createElement(HtmlPreviewView, {
        htmlKey: sampleHtmlEntry.key,
        fileEntry: sampleHtmlEntry,
        vaultLoaded: true,
        sourceNoteKey: null,
        reloadSeq: 0,
        onBack: () => {},
        onReload: () => {},
      })
    );

    expect(html).toContain("返回首页");
    expect(html).not.toContain("返回笔记");
  });
});
