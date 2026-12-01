import { useEffect, useRef, useState } from "react";
import {
  computeScrollProgress,
  DEFAULT_HEADER_HEIGHT,
  findActiveHeading,
  HEADING_ACTIVATION_OFFSET,
  INITIAL_READING_PROGRESS,
  shouldShowHeaderTitle,
  type HeadingPosition,
  type NoteReadingProgressState,
} from "../lib/readingProgress";
import type { TocItem } from "../types";

interface UseNoteReadingProgressOptions {
  enabled: boolean;
  noteKey: string | null;
  toc: TocItem[];
}

export function measureNoteReadingProgress(toc: TocItem[]): NoteReadingProgressState {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return INITIAL_READING_PROGRESS;
  }

  const docEl = document.documentElement;
  const scrollY = window.scrollY || window.pageYOffset || 0;
  const scrollHeight = docEl.scrollHeight || 0;
  const viewportHeight = window.innerHeight || docEl.clientHeight || 0;
  const isScrollable = scrollHeight - viewportHeight > 8;

  const headerEl = document.querySelector<HTMLElement>(".header-bar");
  const headerHeight = headerEl ? headerEl.getBoundingClientRect().height : DEFAULT_HEADER_HEIGHT;

  const titleEl = document.querySelector<HTMLElement>('[data-note-title="true"]');
  const titleBottom = titleEl ? titleEl.getBoundingClientRect().bottom : null;

  const progress = computeScrollProgress(scrollY, scrollHeight, viewportHeight);
  const showHeaderTitle = shouldShowHeaderTitle(titleBottom, headerHeight, scrollY, isScrollable);

  let activeHeading: TocItem | null = null;
  if (toc.length > 0) {
    const positions: HeadingPosition[] = [];
    for (const item of toc) {
      const el = document.getElementById(item.id);
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      // Ignore hidden headings (e.g. inside collapsed <details> callouts)
      if (rect.width === 0 && rect.height === 0) continue;
      positions.push({ item, top: rect.top });
    }
    const activationOffset =
      (headerHeight > 0 ? headerHeight : DEFAULT_HEADER_HEIGHT) + HEADING_ACTIVATION_OFFSET;
    activeHeading = findActiveHeading(positions, activationOffset);
  }

  return {
    showHeaderTitle,
    progress,
    activeHeading,
  };
}

export function useNoteReadingProgress({
  enabled,
  noteKey,
  toc,
}: UseNoteReadingProgressOptions): NoteReadingProgressState {
  const [state, setState] = useState<NoteReadingProgressState>(INITIAL_READING_PROGRESS);
  const prevNoteKeyRef = useRef<string | null>(noteKey);

  useEffect(() => {
    const noteChanged = prevNoteKeyRef.current !== noteKey;
    prevNoteKeyRef.current = noteKey;

    if (!enabled || !noteKey) {
      setState((prev) =>
        prev.showHeaderTitle || prev.progress !== 0 || prev.activeHeading !== null
          ? INITIAL_READING_PROGRESS
          : prev
      );
      return;
    }

    if (noteChanged) {
      setState(INITIAL_READING_PROGRESS);
    }

    let rafId: number | null = null;

    const update = () => {
      rafId = null;
      const next = measureNoteReadingProgress(toc);
      setState((prev) => {
        if (
          prev.showHeaderTitle === next.showHeaderTitle &&
          prev.progress === next.progress &&
          prev.activeHeading?.id === next.activeHeading?.id &&
          prev.activeHeading?.text === next.activeHeading?.text
        ) {
          return prev;
        }
        return next;
      });
    };

    const scheduleUpdate = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(update);
    };

    // Perform an initial measurement right after render settles
    scheduleUpdate();

    window.addEventListener("scroll", scheduleUpdate, { passive: true });
    window.addEventListener("resize", scheduleUpdate, { passive: true });

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      const noteContainer = document.querySelector<HTMLElement>(".note-container");
      if (noteContainer) {
        resizeObserver = new ResizeObserver(scheduleUpdate);
        resizeObserver.observe(noteContainer);
      }
    }

    return () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
      window.removeEventListener("scroll", scheduleUpdate);
      window.removeEventListener("resize", scheduleUpdate);
      resizeObserver?.disconnect();
    };
  }, [enabled, noteKey, toc]);

  return state;
}
