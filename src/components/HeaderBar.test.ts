import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { NoteReadingProgressState } from "../lib/readingProgress";
import type { AuthMode } from "../types";
import { HeaderBar } from "./HeaderBar";

interface RenderHeaderOptions {
  authMode?: AuthMode;
  withLogout?: boolean;
  currentNoteTitle?: string;
  readingState?: NoteReadingProgressState;
}

function renderHeader(options: RenderHeaderOptions = {}): string {
  const {
    authMode = "password",
    withLogout = true,
    currentNoteTitle = "测试笔记",
    readingState,
  } = options;

  return renderToStaticMarkup(
    createElement(HeaderBar, {
      siteTitle: "我的知识库",
      currentNoteTitle,
      noteReady: Boolean(currentNoteTitle),
      readingState,
      hasToc: true,
      refreshing: false,
      authMode,
      themePref: "system",
      accentPref: "obsidian",
      accentSyncStatus: "synced",
      sidebarOpen: true,
      onToggleSidebar: () => {},
      onOpenTocSheet: () => {},
      onRefresh: () => {},
      onChangeTheme: () => {},
      onChangeAccent: () => {},
      onLogout: withLogout ? () => {} : undefined,
      onGoHome: () => {},
    })
  );
}

describe("HeaderBar", () => {
  it("does not render the heatmap button in the top header bar", () => {
    const html = renderHeader({ authMode: "password" });
    expect(html).not.toContain("header-reading-btn");
    expect(html).not.toContain("阅读时长热力图");
    expect(html).not.toContain("热力图");
  });

  it("renders logout button in password mode and hides it in cloudflare-access and none modes", () => {
    const passwordHtml = renderHeader({ authMode: "password", withLogout: true });
    expect(passwordHtml).toContain("退出登录");

    const accessHtml = renderHeader({ authMode: "cloudflare-access", withLogout: true });
    expect(accessHtml).not.toContain("退出登录");

    const noneHtml = renderHeader({ authMode: "none", withLogout: true });
    expect(noneHtml).not.toContain("退出登录");

    const noHandlerHtml = renderHeader({ authMode: "password", withLogout: false });
    expect(noHandlerHtml).not.toContain("退出登录");
  });

  it("hides reading title and progress bar before scrolling past the note title", () => {
    const html = renderHeader({
      currentNoteTitle: "Cloudflare R2 架构说明",
      readingState: {
        showHeaderTitle: false,
        progress: 0,
        activeHeading: null,
      },
    });

    expect(html).not.toContain("is-reading-title-visible");
    expect(html).not.toContain("header-reading-context is-visible");
    expect(html).not.toContain('role="progressbar"');
  });

  it("reveals note title and reading progress bar once scrolled past H1", () => {
    const html = renderHeader({
      currentNoteTitle: "Cloudflare R2 架构说明",
      readingState: {
        showHeaderTitle: true,
        progress: 0.25,
        activeHeading: null,
      },
    });

    expect(html).toContain("is-reading-title-visible");
    expect(html).toContain("header-reading-context is-visible");
    expect(html).toContain("Cloudflare R2 架构说明");
    expect(html).toContain("25%");
    expect(html).toContain('role="progressbar"');
    expect(html).toContain('aria-valuenow="25"');
    expect(html).toContain('width:25.00%');
    expect(html).not.toContain("header-reading-section-btn");
  });

  it("displays active section heading alongside note title as reading progresses", () => {
    const html = renderHeader({
      currentNoteTitle: "Cloudflare R2 架构说明",
      readingState: {
        showHeaderTitle: true,
        progress: 0.64,
        activeHeading: { id: "storage-layer", text: "存储层设计", depth: 2 },
      },
    });

    expect(html).toContain("is-reading-title-visible");
    expect(html).toContain("header-reading-note-btn has-section");
    expect(html).toContain("Cloudflare R2 架构说明");
    expect(html).toContain("header-reading-section-btn");
    expect(html).toContain("存储层设计");
    expect(html).toContain("64%");
    expect(html).toContain('aria-valuenow="64"');
    expect(html).toContain('width:64.00%');
  });

  it("deduplicates section heading when it equals the note title", () => {
    const html = renderHeader({
      currentNoteTitle: "欢迎使用",
      readingState: {
        showHeaderTitle: true,
        progress: 0.4,
        activeHeading: { id: "welcome", text: "欢迎使用", depth: 1 },
      },
    });

    expect(html).toContain("header-reading-note-btn");
    expect(html).not.toContain("header-reading-section-btn");
  });

  it("omits reading context and progress bar when no note is open", () => {
    const html = renderHeader({
      currentNoteTitle: "",
      readingState: {
        showHeaderTitle: true,
        progress: 0.5,
        activeHeading: { id: "sec", text: "章节", depth: 2 },
      },
    });

    expect(html).not.toContain("header-reading-context");
    expect(html).not.toContain('role="progressbar"');
  });
});
