import { useEffect, useState } from "react";
import { X } from "lucide-react";
import {
  DEFAULT_HEADER_HEIGHT,
  findActiveHeading,
  HEADING_ACTIVATION_OFFSET,
  type HeadingPosition,
} from "../lib/readingProgress";
import type { TocItem } from "../types";

interface TocPanelProps {
  items: TocItem[];
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function TocPanel({ items, mobileOpen, onCloseMobile }: TocPanelProps) {
  const [activeId, setActiveId] = useState<string>(items[0]?.id || "");

  useEffect(() => {
    setActiveId(items[0]?.id || "");
    if (items.length === 0) return;

    let rafId: number | null = null;

    const updateActive = () => {
      rafId = null;
      const headerEl = document.querySelector<HTMLElement>(".header-bar");
      const headerHeight = headerEl
        ? headerEl.getBoundingClientRect().height
        : DEFAULT_HEADER_HEIGHT;
      const activationOffset =
        (headerHeight > 0 ? headerHeight : DEFAULT_HEADER_HEIGHT) + HEADING_ACTIVATION_OFFSET;

      const positions: HeadingPosition[] = [];
      for (const item of items) {
        const el = document.getElementById(item.id);
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        if (rect.width === 0 && rect.height === 0) continue;
        positions.push({ item, top: rect.top });
      }

      const active = findActiveHeading(positions, activationOffset);
      const nextId = active?.id || items[0]?.id || "";
      setActiveId((prev) => (prev === nextId ? prev : nextId));
    };

    const scheduleUpdate = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(updateActive);
    };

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
  }, [items]);

  if (items.length === 0) return null;

  const jumpTo = (id: string) => {
    const target = document.getElementById(id);
    if (target) {
      target.scrollIntoView({ behavior: "smooth", block: "start" });
      setActiveId(id);
      if (window.history.replaceState) {
        const url = new URL(window.location.href);
        url.hash = encodeURIComponent(id);
        window.history.replaceState(null, "", url.toString());
      }
    }
    onCloseMobile();
  };

  const listMarkup = (
    <ul className="toc-list">
      {items.map((item) => (
        <li key={item.id}>
          <button
            type="button"
            className={`toc-link toc-depth-${item.depth} ${activeId === item.id ? "is-active" : ""}`}
            onClick={() => jumpTo(item.id)}
          >
            {item.text}
          </button>
        </li>
      ))}
    </ul>
  );

  return (
    <>
      <aside className="toc-panel" aria-label="文章大纲">
        <div className="toc-heading">文章大纲</div>
        {listMarkup}
      </aside>

      {mobileOpen && (
        <div className="mobile-toc-sheet" role="dialog" aria-label="文章大纲">
          <div className="sheet-header">
            <span>文章大纲</span>
            <button
              type="button"
              className="icon-btn"
              onClick={onCloseMobile}
              aria-label="关闭大纲"
            >
              <X size={18} />
            </button>
          </div>
          <div className="sheet-body">{listMarkup}</div>
        </div>
      )}
    </>
  );
}
