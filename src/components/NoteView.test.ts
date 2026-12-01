import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { NoteResponse, ParsedObsidianNote } from "../types";
import { NoteView } from "./NoteView";

const sampleNote: NoteResponse = {
  key: "技术文档/旧笔记.md",
  content: "# 旧笔记\n\n这是旧笔记的正文内容",
  uploaded: "2026-11-30T10:00:00.000Z",
  size: 64,
  etag: "etag-old-note",
};

const sampleParsed: ParsedObsidianNote = {
  html: "<p>这是旧笔记的正文内容</p>",
  toc: [],
  frontmatter: {
    title: "旧笔记标题",
    tags: [],
    aliases: [],
    properties: [],
  },
  inlineTags: [],
};

describe("NoteView states", () => {
  it("renders note-selection welcome screen when no note is selected by default", () => {
    const html = renderToStaticMarkup(
      createElement(NoteView, {
        activeNoteKey: null,
        note: null,
        parsed: null,
        loading: false,
        error: null,
        noteReadingSeconds: 0,
        prevNote: null,
        nextNote: null,
        onNavigateNote: () => {},
        onOpenHeatmap: () => {},
        onOpenSidebar: () => {},
      })
    );

    expect(html).toContain("欢迎使用你的 R2 知识库");
    expect(html).toContain("浏览笔记目录");
  });

  it("renders loading page with target note title and breadcrumb when selecting a new note from empty state", () => {
    const html = renderToStaticMarkup(
      createElement(NoteView, {
        activeNoteKey: "技术文档/Cloudflare R2 架构说明.md",
        note: null,
        parsed: null,
        loading: true,
        error: null,
        noteReadingSeconds: 0,
        prevNote: null,
        nextNote: null,
        onNavigateNote: () => {},
        onOpenHeatmap: () => {},
        onOpenSidebar: () => {},
      })
    );

    expect(html).toContain("note-loading-page");
    expect(html).toContain("技术文档");
    expect(html).toContain("Cloudflare R2 架构说明");
    expect(html).toContain("正在从 Cloudflare R2 读取笔记...");
    expect(html).not.toContain("欢迎使用你的 R2 知识库");
  });

  it("renders loading page instead of stale previous note when switching to a newly selected note", () => {
    const html = renderToStaticMarkup(
      createElement(NoteView, {
        activeNoteKey: "学习笔记/新选择的笔记.md",
        note: sampleNote,
        parsed: sampleParsed,
        loading: true,
        error: null,
        noteReadingSeconds: 120,
        prevNote: null,
        nextNote: null,
        onNavigateNote: () => {},
        onOpenHeatmap: () => {},
        onOpenSidebar: () => {},
      })
    );

    expect(html).toContain("note-loading-page");
    expect(html).toContain("学习笔记");
    expect(html).toContain("新选择的笔记");
    expect(html).toContain("正在从 Cloudflare R2 读取笔记...");
    expect(html).not.toContain("旧笔记标题");
    expect(html).not.toContain("这是旧笔记的正文内容");
  });

  it("renders loading page immediately before loading flag flips when activeNoteKey has not loaded yet", () => {
    const html = renderToStaticMarkup(
      createElement(NoteView, {
        activeNoteKey: "新笔记.md",
        note: null,
        parsed: null,
        loading: false,
        error: null,
        noteReadingSeconds: 0,
        prevNote: null,
        nextNote: null,
        onNavigateNote: () => {},
        onOpenHeatmap: () => {},
      })
    );

    expect(html).toContain("note-loading-page");
    expect(html).toContain("新笔记");
    expect(html).not.toContain("欢迎使用你的 R2 知识库");
  });

  it("keeps showing the loaded note while refreshing the same note in background", () => {
    const html = renderToStaticMarkup(
      createElement(NoteView, {
        activeNoteKey: sampleNote.key,
        note: sampleNote,
        parsed: sampleParsed,
        loading: true,
        error: null,
        noteReadingSeconds: 60,
        prevNote: null,
        nextNote: null,
        onNavigateNote: () => {},
        onOpenHeatmap: () => {},
      })
    );

    expect(html).toContain("旧笔记标题");
    expect(html).toContain("这是旧笔记的正文内容");
    expect(html).not.toContain("note-loading-page");
  });

  it("renders error screen with retry button when note fails to load", () => {
    const html = renderToStaticMarkup(
      createElement(NoteView, {
        activeNoteKey: "缺失笔记.md",
        note: null,
        parsed: null,
        loading: false,
        error: "请求失败 (404)",
        noteReadingSeconds: 0,
        prevNote: null,
        nextNote: null,
        onNavigateNote: () => {},
        onRetry: () => {},
        onOpenHeatmap: () => {},
      })
    );

    expect(html).toContain("笔记加载失败");
    expect(html).toContain("请求失败 (404)");
    expect(html).toContain("重新加载");
    expect(html).not.toContain("note-loading-page");
  });
});
