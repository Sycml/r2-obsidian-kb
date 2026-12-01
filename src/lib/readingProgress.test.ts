import { afterEach, describe, expect, it } from "vitest";
import {
  computeScrollProgress,
  DEFAULT_HEADER_HEIGHT,
  findActiveHeading,
  getDistinctSectionHeading,
  HEADING_ACTIVATION_OFFSET,
  shouldShowHeaderTitle,
} from "./readingProgress";
import { measureNoteReadingProgress } from "../hooks/useNoteReadingProgress";
import type { TocItem } from "../types";

const sampleToc: TocItem[] = [
  { id: "intro", text: "架构概览", depth: 2 },
  { id: "storage", text: "存储层设计", depth: 2 },
  { id: "caching", text: "边缘缓存", depth: 3 },
];

describe("readingProgress utilities", () => {
  it("computes normalized scroll progress clamped to [0, 1]", () => {
    expect(computeScrollProgress(0, 2000, 800)).toBe(0);
    expect(computeScrollProgress(600, 2000, 800)).toBe(0.5);
    expect(computeScrollProgress(1200, 2000, 800)).toBe(1);
    expect(computeScrollProgress(-40, 2000, 800)).toBe(0);
    expect(computeScrollProgress(1500, 2000, 800)).toBe(1);
  });

  it("returns 0 progress when page is not scrollable", () => {
    expect(computeScrollProgress(0, 600, 800)).toBe(0);
    expect(computeScrollProgress(0, 800, 800)).toBe(0);
  });

  it("reveals header title only when scrollable and note H1 has passed under header", () => {
    expect(shouldShowHeaderTitle(120, 54, 0, true)).toBe(false);
    expect(shouldShowHeaderTitle(63, 54, 40, true)).toBe(false);
    expect(shouldShowHeaderTitle(62, 54, 60, true)).toBe(true);
    expect(shouldShowHeaderTitle(-20, 54, 180, true)).toBe(true);
    // Non-scrollable short note should not reveal header title
    expect(shouldShowHeaderTitle(40, 54, 100, false)).toBe(false);
    // Fallback when title element is absent
    expect(shouldShowHeaderTitle(null, 54, 30, true)).toBe(false);
    expect(shouldShowHeaderTitle(null, 54, 120, true)).toBe(true);
  });

  it("finds the active section heading based on activation offset", () => {
    const activation = DEFAULT_HEADER_HEIGHT + HEADING_ACTIVATION_OFFSET; // 86

    // All headings below reading line -> null
    expect(
      findActiveHeading(
        [
          { item: sampleToc[0], top: 240 },
          { item: sampleToc[1], top: 680 },
          { item: sampleToc[2], top: 1120 },
        ],
        activation
      )
    ).toBeNull();

    // First heading crossed reading line
    expect(
      findActiveHeading(
        [
          { item: sampleToc[0], top: 72 },
          { item: sampleToc[1], top: 480 },
          { item: sampleToc[2], top: 920 },
        ],
        activation
      )
    ).toEqual(sampleToc[0]);

    // Deep inside third heading
    expect(
      findActiveHeading(
        [
          { item: sampleToc[0], top: -820 },
          { item: sampleToc[1], top: -320 },
          { item: sampleToc[2], top: 40 },
        ],
        activation
      )
    ).toEqual(sampleToc[2]);
  });

  it("deduplicates section heading when it matches the note title", () => {
    expect(
      getDistinctSectionHeading("Cloudflare R2 架构说明", {
        id: "cloudflare-r2",
        text: "Cloudflare R2 架构说明",
        depth: 1,
      })
    ).toBeNull();

    expect(
      getDistinctSectionHeading("Cloudflare R2 架构说明", {
        id: "storage",
        text: "存储层设计",
        depth: 2,
      })
    ).toEqual({ id: "storage", text: "存储层设计", depth: 2 });

    expect(getDistinctSectionHeading("任意笔记", null)).toBeNull();
  });
});

describe("measureNoteReadingProgress DOM integration", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("reads header height, note title position, visible headings, and ignores collapsed headings", () => {
    document.body.innerHTML = `
      <header class="header-bar"></header>
      <article class="note-container">
        <h1 class="note-title" data-note-title="true">架构文档</h1>
        <h2 id="intro">架构概览</h2>
        <h2 id="storage">存储层设计</h2>
        <h3 id="caching">边缘缓存</h3>
      </article>
    `;

    const headerEl = document.querySelector<HTMLElement>(".header-bar")!;
    const titleEl = document.querySelector<HTMLElement>('[data-note-title="true"]')!;
    const introEl = document.getElementById("intro")!;
    const storageEl = document.getElementById("storage")!;
    const cachingEl = document.getElementById("caching")!;

    headerEl.getBoundingClientRect = () =>
      ({ top: 0, bottom: 54, height: 54, width: 1200, left: 0, right: 1200, x: 0, y: 0, toJSON() {} });
    titleEl.getBoundingClientRect = () =>
      ({ top: -180, bottom: -140, height: 40, width: 700, left: 0, right: 700, x: 0, y: -180, toJSON() {} });
    introEl.getBoundingClientRect = () =>
      ({ top: -60, bottom: -30, height: 30, width: 700, left: 0, right: 700, x: 0, y: -60, toJSON() {} });
    storageEl.getBoundingClientRect = () =>
      ({ top: 70, bottom: 100, height: 30, width: 700, left: 0, right: 700, x: 0, y: 70, toJSON() {} });
    // Collapsed/hidden heading inside closed <details> has 0x0 rect at top: 0
    cachingEl.getBoundingClientRect = () =>
      ({ top: 0, bottom: 0, height: 0, width: 0, left: 0, right: 0, x: 0, y: 0, toJSON() {} });

    Object.defineProperty(document.documentElement, "scrollHeight", {
      configurable: true,
      value: 2000,
    });
    Object.defineProperty(window, "innerHeight", {
      configurable: true,
      value: 800,
    });
    Object.defineProperty(window, "scrollY", {
      configurable: true,
      value: 600,
    });

    const result = measureNoteReadingProgress(sampleToc);
    expect(result.showHeaderTitle).toBe(true);
    expect(result.progress).toBe(0.5);
    expect(result.activeHeading).toEqual(sampleToc[1]);
  });
});
